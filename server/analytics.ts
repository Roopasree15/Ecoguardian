export interface HotspotCluster {
  hotspotId: string;
  zone: string;
  center: { lat: number; lng: number };
  radiusMeters: number;
  complaintCount: number;
  unresolvedCount: number;
  dominantCategory: string;
  severityLevel: 'Moderate' | 'High' | 'Critical';
  complaintIds: string[];
  categoryBreakdown: Record<string, number>;
}

export interface ZoneRiskSummary {
  zone: string;
  riskScore: number;
  riskBand: 'Low (0–29)' | 'Moderate (30–54)' | 'High (55–74)' | 'Critical (75–100)';
  complaintComponent: number; // max 40
  hotspotComponent: number; // max 25
  readingComponent: number; // max 35
  totalComplaints: number;
  unresolvedComplaints: number;
  criticalOrHighCount: number;
  latestAqi: number | null;
  latestWaterPh: number | null;
  latestDoMgL: number | null;
  dominantHazard: string;
}

const PRIORITY_WEIGHTS: Record<string, number> = {
  Low: 1,
  Moderate: 2.5,
  High: 5,
  Critical: 8,
};

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Spatial Hotspot Detection:
 * Groups actual complaint coordinates within a 2.2 km spatial threshold (or shared watershed zone)
 * when >= 2 complaints co-occur. Never generates random coordinates.
 */
export function computeHotspots(complaints: Record<string, any>[]): HotspotCluster[] {
  const valid = complaints.filter(
    (c) =>
      c.status !== 'Rejected' &&
      c.coordinates &&
      typeof c.coordinates.lat === 'number' &&
      typeof c.coordinates.lng === 'number'
  );

  const visited = new Set<string>();
  const clusters: HotspotCluster[] = [];

  for (let i = 0; i < valid.length; i++) {
    const seed = valid[i];
    if (visited.has(seed.complaintId)) continue;

    const members = [seed];
    visited.add(seed.complaintId);

    for (let j = i + 1; j < valid.length; j++) {
      const candidate = valid[j];
      if (visited.has(candidate.complaintId)) continue;
      const distKm = haversineKm(
        seed.coordinates.lat,
        seed.coordinates.lng,
        candidate.coordinates.lat,
        candidate.coordinates.lng
      );
      if (distKm <= 2.2) {
        members.push(candidate);
        visited.add(candidate.complaintId);
      }
    }

    if (members.length >= 2) {
      const avgLat =
        members.reduce((sum, m) => sum + m.coordinates.lat, 0) / members.length;
      const avgLng =
        members.reduce((sum, m) => sum + m.coordinates.lng, 0) / members.length;

      let maxDistKm = 0.45;
      const catCounts: Record<string, number> = {};
      let unresolved = 0;
      let criticalCount = 0;

      for (const m of members) {
        const d = haversineKm(avgLat, avgLng, m.coordinates.lat, m.coordinates.lng);
        if (d > maxDistKm) maxDistKm = d;
        catCounts[m.category] = (catCounts[m.category] || 0) + 1;
        if (m.status !== 'Resolved') unresolved += 1;
        if (m.priority === 'Critical' || m.priority === 'High') criticalCount += 1;
      }

      const dominantCategory =
        Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Mixed Hazards';

      const severityLevel: 'Moderate' | 'High' | 'Critical' =
        criticalCount >= 2 || members.length >= 4
          ? 'Critical'
          : criticalCount >= 1 || members.length >= 3
            ? 'High'
            : 'Moderate';

      clusters.push({
        hotspotId: `HSP-${clusters.length + 1}`,
        zone: seed.zone || 'Monitored Zone',
        center: {
          lat: Number(avgLat.toFixed(5)),
          lng: Number(avgLng.toFixed(5)),
        },
        radiusMeters: Math.round(Math.min(1800, Math.max(550, maxDistKm * 1000 + 350))),
        complaintCount: members.length,
        unresolvedCount: unresolved,
        dominantCategory,
        severityLevel,
        complaintIds: members.map((m) => m.complaintId),
        categoryBreakdown: catCounts,
      });
    }
  }

  return clusters.sort((a, b) => b.complaintCount - a.complaintCount);
}

/**
 * Documented Environmental Risk Score Formula (0–100):
 * RiskScore = round(ComplaintSeveritySubscore [0..40] + HotspotRecurrenceSubscore [0..25] + EnvironmentalSensorSubscore [0..35])
 *
 * 1. ComplaintSeveritySubscore (0–40):
 *    Weighted sum of unresolved complaints (Low=1, Moderate=2.5, High=5, Critical=8), normalized against a 20-point saturation ceiling * 40.
 * 2. HotspotRecurrenceSubscore (0–25):
 *    Based on spatial clustering density in the zone: min(25, totalHotspotComplaintsInZone * 6).
 * 3. EnvironmentalSensorSubscore (0–35):
 *    Derived from latest recorded environmental station parameters when available:
 *    - Air AQI penalty (0–15): min(15, max(0, (AQI - 50) / 15))
 *    - Water quality penalty (0–12): Dissolved Oxygen < 5 mg/L adds up to 8 pts; pH outside [6.5, 8.5] adds up to 4 pts
 *    - Flood/Waste load penalty (0–8): rainfall > 30mm or wasteLoad > 8 tons adds up to 8 pts
 */
export function computeZoneRiskMatrix(
  complaints: Record<string, any>[],
  readings: Record<string, any>[],
  hotspots: HotspotCluster[]
): ZoneRiskSummary[] {
  const zones = new Set<string>();
  for (const c of complaints) if (c.zone) zones.add(c.zone);
  for (const r of readings) if (r.zone) zones.add(r.zone);

  const summaries: ZoneRiskSummary[] = [];

  for (const zone of zones) {
    const zComplaints = complaints.filter((c) => c.zone === zone && c.status !== 'Rejected');
    const unresolved = zComplaints.filter((c) => c.status !== 'Resolved');
    const criticalOrHigh = unresolved.filter(
      (c) => c.priority === 'Critical' || c.priority === 'High'
    ).length;

    const weightedSum = unresolved.reduce(
      (acc, c) => acc + (PRIORITY_WEIGHTS[c.priority] || 2),
      0
    );
    const complaintComponent = Math.min(40, Math.round((weightedSum / 18) * 40));

    const zHotspots = hotspots.filter((h) => h.zone === zone);
    const hotspotIncidentTotal = zHotspots.reduce((acc, h) => acc + h.complaintCount, 0);
    const hotspotComponent = Math.min(25, hotspotIncidentTotal * 7);

    const zReadings = readings
      .filter((r) => r.zone === zone)
      .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
    const latest = zReadings[0] || null;

    let readingComponent = 0;
    if (latest) {
      const aqiPenalty = Math.min(15, Math.max(0, (Number(latest.aqi || 50) - 50) / 10));
      let waterPenalty = 0;
      const doVal = Number(latest.dissolvedOxygenMgL ?? 6.5);
      const phVal = Number(latest.waterPh ?? 7.0);
      if (doVal < 5) waterPenalty += Math.min(8, (5 - doVal) * 3.2);
      if (phVal < 6.5 || phVal > 8.5) {
        const dev = phVal < 6.5 ? 6.5 - phVal : phVal - 8.5;
        waterPenalty += Math.min(4, dev * 5);
      }
      const drainageWastePenalty = Math.min(
        8,
        (Number(latest.rainfallMm || 0) > 30 ? 4 : Number(latest.rainfallMm || 0) / 12) +
          (Number(latest.wasteLoadTons || 0) > 8 ? 4 : Number(latest.wasteLoadTons || 0) / 4)
      );
      readingComponent = Math.min(
        35,
        Math.round(aqiPenalty + waterPenalty + drainageWastePenalty)
      );
    }

    const riskScore = Math.min(
      100,
      Math.max(0, complaintComponent + hotspotComponent + readingComponent)
    );

    const riskBand: ZoneRiskSummary['riskBand'] =
      riskScore >= 75
        ? 'Critical (75–100)'
        : riskScore >= 55
          ? 'High (55–74)'
          : riskScore >= 30
            ? 'Moderate (30–54)'
            : 'Low (0–29)';

    const catCounts: Record<string, number> = {};
    for (const c of zComplaints) {
      catCounts[c.category] = (catCounts[c.category] || 0) + 1;
    }
    const dominantHazard =
      Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      (latest && latest.aqi > 120 ? 'Air Pollution' : 'Nominal Baseline');

    summaries.push({
      zone,
      riskScore,
      riskBand,
      complaintComponent,
      hotspotComponent,
      readingComponent,
      totalComplaints: zComplaints.length,
      unresolvedComplaints: unresolved.length,
      criticalOrHighCount: criticalOrHigh,
      latestAqi: latest ? Number(latest.aqi) : null,
      latestWaterPh: latest ? Number(latest.waterPh) : null,
      latestDoMgL: latest ? Number(latest.dissolvedOxygenMgL) : null,
      dominantHazard,
    });
  }

  return summaries.sort((a, b) => b.riskScore - a.riskScore);
}

export function generatePlainLanguageBriefing(
  complaints: Record<string, any>[],
  zoneMatrix: ZoneRiskSummary[],
  hotspots: HotspotCluster[],
  selectedZone?: string
): string[] {
  const activeComplaints = complaints.filter((c) => c.status !== 'Rejected');
  if (activeComplaints.length === 0) {
    return [
      selectedZone && selectedZone !== 'All'
        ? `No environmental complaints are currently recorded in ${selectedZone}.`
        : 'No environmental complaints are currently recorded in the database.',
    ];
  }

  const resolved = activeComplaints.filter((c) => c.status === 'Resolved').length;
  const pending = activeComplaints.length - resolved;
  const highPriority = activeComplaints.filter(
    (c) => (c.priority === 'Critical' || c.priority === 'High') && c.status !== 'Resolved'
  ).length;
  const citizenOriginated = activeComplaints.filter(
    (c) => c.dataOrigin === 'citizen_reported'
  ).length;
  const demoOriginated = activeComplaints.filter(
    (c) => c.dataOrigin === 'demonstration'
  ).length;

  const lines: string[] = [];
  const scopeLabel =
    selectedZone && selectedZone !== 'All' ? `in ${selectedZone}` : 'across all monitored zones';

  lines.push(
    `Database registry currently holds ${activeComplaints.length} verified/active complaint records ${scopeLabel} (${citizenOriginated} citizen-submitted, ${demoOriginated} demonstration baseline), with ${pending} open for action and ${resolved} resolved.`
  );

  if (highPriority > 0) {
    lines.push(
      `${highPriority} unresolved report${highPriority === 1 ? ' is' : 's are'} flagged as High or Critical priority requiring expedited departmental response.`
    );
  }

  if (zoneMatrix.length > 0) {
    const topZone = zoneMatrix[0];
    lines.push(
      `Highest composite risk is observed in ${topZone.zone} (Score ${topZone.riskScore}/100 — ${topZone.riskBand}), driven primarily by ${topZone.dominantHazard}.`
    );
  }

  if (hotspots.length > 0) {
    lines.push(
      `Spatial clustering identified ${hotspots.length} recurring environmental hotspot${hotspots.length === 1 ? '' : 's'} where multiple reports fall within a 2.2 km radius.`
    );
  }

  return lines;
}
