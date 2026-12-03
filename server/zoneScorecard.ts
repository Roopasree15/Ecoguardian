import { haversineKm } from './analytics.ts';

export type ScorecardWindow = '30' | '90' | 'all';

export interface RepeatedHazardSite {
  siteId: string;
  zone: string;
  locationLabel: string;
  center: { lat: number; lng: number };
  radiusMeters: number;
  complaintCount: number;
  resolvedCount: number;
  unresolvedCount: number;
  reopenedAfterResolution: boolean;
  dominantCategory: string;
  complaintIds: string[];
  firstReportedAt: string;
  latestReportedAt: string;
}

export interface AirReadingPoint {
  readingId: string;
  stationId: string;
  stationName: string;
  recordedAt: string;
  aqi: number;
  pm25: number;
  dataOrigin: string;
}

export interface WaterReadingPoint {
  readingId: string;
  stationId: string;
  stationName: string;
  recordedAt: string;
  waterPh: number;
  dissolvedOxygenMgL: number;
  turbidityNtu: number;
  wqi: number;
  dataOrigin: string;
}

export interface FormulaAuditEntry {
  id: string;
  metricName: string;
  dimension: 'Environmental Outcome' | 'Administrative Execution' | 'Community Participation';
  baseWeight: string;
  effectiveWeight: string;
  symbolicFormula: string;
  liveSubstitution: string;
  score: number | null;
  availabilityNote?: string;
}

export type DivergenceQuadrant =
  | 'True Ecological Recovery'
  | 'Admin Closure Without Ecological Gain'
  | 'Ecological Resilience / Admin Lag'
  | 'Priority Field & Governance Deficit';

export interface ZoneScorecardItem {
  zone: string;
  windowLabel: string;

  // Headline Distinct Indices (0-100)
  environmentalImprovementScore: number;
  administrativePerformanceScore: number;
  communityParticipationScore: number;
  divergenceGap: number; // administrativePerformanceScore - environmentalImprovementScore
  quadrant: DivergenceQuadrant;
  verdictSummary: string;

  // 1. Environmental Complaint Frequency
  complaintFrequency: {
    totalComplaints: number;
    openComplaints: number;
    highOrCriticalCount: number;
    recentHalfCount: number;
    priorHalfCount: number;
    ratePer30Days: number;
    trendDirection: 'Declining (Improving)' | 'Stable' | 'Rising (Worsening)';
    volumeScore: number;
    trajectoryScore: number;
    score: number;
    formulaSubstitution: string;
  };

  // 2. Complaint Resolution Rate (Administrative)
  complaintResolution: {
    resolvedCount: number;
    totalComplaints: number;
    rawResolutionRatePct: number;
    stageWeightedProgressPct: number;
    dispatchedCount: number;
    dispatchRatePct: number;
    tasksTotal: number;
    tasksCompleted: number;
    taskExecutionScore: number;
    queriesTotal: number;
    queriesResponded: number;
    pendingUpdateRequests: number;
    queryResponseScore: number;
    medianResolutionHours: number | null;
    score: number;
    formulaSubstitution: string;
  };

  // 3. Repeated Hazard Locations
  repeatedHazards: {
    clusterRadiusMeters: number;
    repeatedSiteCount: number;
    repeatedComplaintCount: number;
    reopenedAfterResolutionCount: number;
    recurrenceSharePct: number;
    nonRecurrenceScore: number;
    sites: RepeatedHazardSite[];
    formulaSubstitution: string;
  };

  // 4. Available Air-Quality Trends
  airQualityTrend: {
    available: boolean;
    readingCount: number;
    trendStatus: 'multi_point_trend' | 'single_snapshot' | 'unavailable';
    stationNames: string[];
    earliestAqi: number | null;
    latestAqi: number | null;
    aqiDelta: number | null; // latest - earliest (negative means cleaner air)
    aqiImprovementPct: number | null; // positive means cleaner air
    olsSlopePerReading: number | null;
    earliestPm25: number | null;
    latestPm25: number | null;
    direction: 'Improving' | 'Stable' | 'Worsening' | 'Single Reading' | 'No Station';
    ambientStateScore: number | null;
    trendDirectionScore: number | null;
    score: number | null;
    series: AirReadingPoint[];
    formulaSubstitution: string;
  };

  // 5. Water-Quality Trends
  waterQualityTrend: {
    available: boolean;
    readingCount: number;
    trendStatus: 'multi_point_trend' | 'single_snapshot' | 'unavailable';
    stationNames: string[];
    earliestWqi: number | null;
    latestWqi: number | null;
    wqiDelta: number | null; // latest - earliest (positive means cleaner water)
    olsSlopePerReading: number | null;
    latestPh: number | null;
    latestDoMgL: number | null;
    latestTurbidityNtu: number | null;
    direction: 'Improving' | 'Stable' | 'Worsening' | 'Single Reading' | 'No Station';
    waterStateScore: number | null;
    trendDirectionScore: number | null;
    score: number | null;
    series: WaterReadingPoint[];
    formulaSubstitution: string;
  };

  // 6. Community Environmental Participation
  communityParticipation: {
    uniqueReporterCount: number;
    citizenReportedCount: number;
    demonstrationCount: number;
    evidenceBackedCount: number;
    evidenceRatePct: number;
    followUpCount: number;
    categoriesMonitored: number;
    subscores: {
      activeReporters: number;
      evidenceCompleteness: number;
      civicFollowUp: number;
      hazardCoverage: number;
    };
    score: number;
    formulaSubstitution: string;
  };

  // Effective Environmental Weights (auto-renormalized when sensors absent)
  effectiveEnvironmentalWeights: {
    complaintFrequency: number;
    nonRecurrence: number;
    airQualityTrend: number;
    waterQualityTrend: number;
    renormalizedNote: string;
  };

  formulaLedger: FormulaAuditEntry[];
}

export interface ZoneScorecardResponse {
  generatedAt: string;
  windowDays: ScorecardWindow;
  windowLabel: string;
  zones: ZoneScorecardItem[];
  citywideSummary: {
    monitoredZoneCount: number;
    avgEnvironmentalImprovementScore: number;
    avgAdministrativePerformanceScore: number;
    avgCommunityParticipationScore: number;
    totalComplaintsInWindow: number;
    overallResolutionRatePct: number;
    totalRepeatedSites: number;
    totalPostResolutionRecurrences: number;
    quadrantCounts: Record<DivergenceQuadrant, number>;
  };
  methodologyNotes: {
    separationPrinciple: string;
    repeatClusterRule: string;
    missingSensorPolicy: string;
  };
}

const DEFAULT_ZONES = [
  'Bellandur Watershed',
  'Peenya Industrial Belt',
  'Cubbon Canopy Zone',
  'Koramangala Floodplain',
  'Hebbal Lake Corridor',
];

const STAGE_PROGRESS_WEIGHT: Record<string, number> = {
  'Report Submitted': 0.1,
  'Under Review': 0.25,
  Verified: 0.45,
  'Assigned to Department': 0.65,
  'Action in Progress': 0.82,
  Resolved: 1.0,
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Computes a deterministic 0-100 Water Quality Index (WQI) from recorded physical parameters:
 * - Dissolved Oxygen (0..45 pts): full credit >= 7.0 mg/L, zero <= 1.5 mg/L
 * - Water pH (0..30 pts): full credit inside [6.5, 8.5], linearly penalized outside by up to 2.0 pH units
 * - Turbidity (0..25 pts): full credit <= 5 NTU, zero >= 50 NTU
 */
export function computeReadingWqi(
  doMgL: number,
  waterPh: number,
  turbidityNtu: number
): number {
  const doPts = 45 * clamp((doMgL - 1.5) / 5.5, 0, 1);
  const phDeviation = waterPh < 6.5 ? 6.5 - waterPh : waterPh > 8.5 ? waterPh - 8.5 : 0;
  const phPts = 30 * clamp(1 - phDeviation / 2.0, 0, 1);
  const turbPts = 25 * clamp(1 - Math.max(0, turbidityNtu - 5) / 45, 0, 1);
  return round1(doPts + phPts + turbPts);
}

function computeOlsSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const xMean = (n - 1) / 2;
  const yMean = values.reduce((acc, v) => acc + v, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * (values[i] - yMean);
    den += (i - xMean) ** 2;
  }
  return den === 0 ? 0 : round1(num / den);
}

/**
 * Detects repeated hazard locations within a single geographical zone using a tight
 * 550-meter Haversine threshold (site-level recurrence, distinct from wider 2.2 km watershed hotspots).
 * Also checks chronological status history to flag sites where a hazard recurred AFTER an earlier
 * complaint at the same site was marked Resolved.
 */
function detectZoneRepeatedSites(
  zone: string,
  zoneComplaints: Record<string, any>[],
  historyByComplaint: Map<string, Record<string, any>[]>
): RepeatedHazardSite[] {
  const valid = zoneComplaints
    .filter(
      (c) =>
        c.status !== 'Rejected' &&
        c.coordinates &&
        typeof c.coordinates.lat === 'number' &&
        typeof c.coordinates.lng === 'number'
    )
    .sort(
      (a, b) =>
        new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );

  const visited = new Set<string>();
  const sites: RepeatedHazardSite[] = [];
  const CLUSTER_KM = 0.55; // 550 meters site-level recurrence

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
      if (distKm <= CLUSTER_KM) {
        members.push(candidate);
        visited.add(candidate.complaintId);
      }
    }

    if (members.length >= 2) {
      const avgLat =
        members.reduce((sum, m) => sum + m.coordinates.lat, 0) / members.length;
      const avgLng =
        members.reduce((sum, m) => sum + m.coordinates.lng, 0) / members.length;

      let maxSpreadMeters = 60;
      const catCounts: Record<string, number> = {};
      let resolvedCount = 0;
      let unresolvedCount = 0;

      // Determine earliest resolution timestamp in this spatial site
      let earliestResolvedTs = Infinity;
      let latestCreatedTs = 0;

      for (const m of members) {
        const dMeters =
          haversineKm(avgLat, avgLng, m.coordinates.lat, m.coordinates.lng) * 1000;
        if (dMeters > maxSpreadMeters) maxSpreadMeters = dMeters;
        catCounts[m.category] = (catCounts[m.category] || 0) + 1;

        const createdTs = new Date(m.createdAt || 0).getTime();
        if (createdTs > latestCreatedTs) latestCreatedTs = createdTs;

        if (m.status === 'Resolved') {
          resolvedCount += 1;
          const hist = historyByComplaint.get(String(m.complaintId)) || [];
          const resolvedEvent = hist.find((h) => h.newStatus === 'Resolved');
          const resTs = resolvedEvent
            ? new Date(resolvedEvent.timestamp || m.updatedAt || m.createdAt).getTime()
            : new Date(m.updatedAt || m.createdAt).getTime();
          if (resTs < earliestResolvedTs) earliestResolvedTs = resTs;
        } else {
          unresolvedCount += 1;
        }
      }

      // True when a subsequent complaint was filed at this location AFTER an earlier one was closed
      const reopenedAfterResolution =
        resolvedCount > 0 && latestCreatedTs > earliestResolvedTs;

      const dominantCategory =
        Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
        'Mixed Hazards';

      const latestMember = members[members.length - 1];
      const firstMember = members[0];

      sites.push({
        siteId: `RPT-${sites.length + 1}-${zone.slice(0, 3).toUpperCase()}`,
        zone,
        locationLabel: latestMember.locationName || firstMember.locationName || zone,
        center: {
          lat: Number(avgLat.toFixed(5)),
          lng: Number(avgLng.toFixed(5)),
        },
        radiusMeters: Math.round(clamp(maxSpreadMeters + 45, 75, 550)),
        complaintCount: members.length,
        resolvedCount,
        unresolvedCount,
        reopenedAfterResolution,
        dominantCategory,
        complaintIds: members.map((m) => String(m.complaintId)),
        firstReportedAt: String(firstMember.createdAt || ''),
        latestReportedAt: String(latestMember.createdAt || ''),
      });
    }
  }

  return sites.sort((a, b) => b.complaintCount - a.complaintCount);
}

export function computeGeographicalZoneScorecards(params: {
  complaints: Record<string, any>[];
  readings: Record<string, any>[];
  tasks: Record<string, any>[];
  queries: Record<string, any>[];
  statusHistory: Record<string, any>[];
  campaignParticipations?: Record<string, any>[];
  windowDays?: ScorecardWindow;
}): ZoneScorecardResponse {
  const windowDays: ScorecardWindow =
    params.windowDays === '30' || params.windowDays === '90' ? params.windowDays : 'all';

  const nowMs = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const activeAllTime = params.complaints.filter((c) => c.status !== 'Rejected');

  // Determine evaluation time bounds
  let windowStartMs = 0;
  let effectiveSpanDays = 90;
  if (windowDays === '30') {
    windowStartMs = nowMs - 30 * dayMs;
    effectiveSpanDays = 30;
  } else if (windowDays === '90') {
    windowStartMs = nowMs - 90 * dayMs;
    effectiveSpanDays = 90;
  } else {
    const timestamps = activeAllTime
      .map((c) => new Date(c.createdAt || nowMs).getTime())
      .filter((t) => Number.isFinite(t) && t > 0);
    const earliestMs =
      timestamps.length > 0 ? Math.min(...timestamps) : nowMs - 90 * dayMs;
    windowStartMs = earliestMs;
    effectiveSpanDays = Math.max(30, Math.round((nowMs - earliestMs) / dayMs));
  }

  const midpointMs = windowStartMs + (nowMs - windowStartMs) / 2;

  const windowLabel =
    windowDays === '30'
      ? 'Rolling 30-Day Evaluation Window'
      : windowDays === '90'
        ? 'Rolling 90-Day Evaluation Window'
        : `Complete Registry Span (${effectiveSpanDays} Days)`;

  // Index status history by complaintId
  const historyByComplaint = new Map<string, Record<string, any>[]>();
  for (const h of params.statusHistory) {
    const cid = String(h.complaintId || '');
    if (!cid) continue;
    const arr = historyByComplaint.get(cid) || [];
    arr.push(h);
    historyByComplaint.set(cid, arr);
  }

  // Discover all monitored and citizen-contributed zones
  const zoneSet = new Set<string>(DEFAULT_ZONES);
  for (const c of activeAllTime) {
    if (c.zone && String(c.zone).trim()) zoneSet.add(String(c.zone).trim());
  }
  for (const r of params.readings) {
    if (r.zone && String(r.zone).trim()) zoneSet.add(String(r.zone).trim());
  }

  const sortedZones = Array.from(zoneSet).sort();
  const zoneItems: ZoneScorecardItem[] = [];

  for (const zone of sortedZones) {
    const zoneComplaintsAll = activeAllTime.filter((c) => c.zone === zone);
    const zoneComplaints =
      windowDays === 'all'
        ? zoneComplaintsAll
        : zoneComplaintsAll.filter(
            (c) => new Date(c.createdAt || 0).getTime() >= windowStartMs
          );

    const complaintIdSet = new Set(zoneComplaints.map((c) => String(c.complaintId)));
    const allZoneComplaintIdSet = new Set(
      zoneComplaintsAll.map((c) => String(c.complaintId))
    );

    const zoneReadingsAll = params.readings
      .filter((r) => r.zone === zone)
      .sort(
        (a, b) =>
          new Date(a.recordedAt || 0).getTime() - new Date(b.recordedAt || 0).getTime()
      );
    const zoneReadings =
      windowDays === 'all'
        ? zoneReadingsAll
        : zoneReadingsAll.filter(
            (r) => new Date(r.recordedAt || 0).getTime() >= windowStartMs
          );
    // If 30d filter leaves <2 readings but station has historical readings, prefer window readings if >=1, else use station's latest available within window
    const readingsForEval = zoneReadings;

    // =========================================================================
    // MEASURE 1: ENVIRONMENTAL COMPLAINT FREQUENCY
    // =========================================================================
    const totalComplaints = zoneComplaints.length;
    const resolvedComplaints = zoneComplaints.filter(
      (c) => c.status === 'Resolved'
    ).length;
    const openComplaints = totalComplaints - resolvedComplaints;
    const highOrCriticalCount = zoneComplaints.filter(
      (c) => c.priority === 'Critical' || c.priority === 'High'
    ).length;

    let priorHalfCount = 0;
    let recentHalfCount = 0;
    for (const c of zoneComplaints) {
      const ts = new Date(c.createdAt || nowMs).getTime();
      if (ts < midpointMs) priorHalfCount += 1;
      else recentHalfCount += 1;
    }

    const ratePer30Days = round1((totalComplaints / effectiveSpanDays) * 30);
    // Volume saturation ceiling: 6 complaints per 30-day equivalent (or 8 in window)
    const saturationBenchmark = Math.max(4, round1((effectiveSpanDays / 30) * 2.5));
    const volumeScore = Math.round(
      100 * clamp(1 - totalComplaints / saturationBenchmark, 0, 1)
    );

    let trajectoryScore = 75;
    let freqTrendDirection: 'Declining (Improving)' | 'Stable' | 'Rising (Worsening)' =
      'Stable';
    if (totalComplaints > 0) {
      const diffRatio =
        (priorHalfCount - recentHalfCount) /
        Math.max(1, priorHalfCount + recentHalfCount);
      trajectoryScore = Math.round(clamp(50 + 50 * diffRatio, 0, 100));
      if (recentHalfCount < priorHalfCount) freqTrendDirection = 'Declining (Improving)';
      else if (recentHalfCount > priorHalfCount) freqTrendDirection = 'Rising (Worsening)';
    } else {
      trajectoryScore = 100;
    }

    const freqScore = Math.round(0.6 * volumeScore + 0.4 * trajectoryScore);
    const freqFormulaSub = `0.60 × Volume[100×(1 - ${totalComplaints}/${saturationBenchmark})=${volumeScore}] + 0.40 × Trajectory[prior=${priorHalfCount}, recent=${recentHalfCount} → ${trajectoryScore}] = ${freqScore}`;

    // =========================================================================
    // MEASURE 2: COMPLAINT RESOLUTION RATE & ADMINISTRATIVE PERFORMANCE
    // =========================================================================
    const rawResolutionRatePct =
      totalComplaints > 0
        ? round1((resolvedComplaints / totalComplaints) * 100)
        : 100;

    const stageWeightedProgressPct =
      totalComplaints > 0
        ? round1(
            (zoneComplaints.reduce(
              (acc, c) => acc + (STAGE_PROGRESS_WEIGHT[c.status] ?? 0.1),
              0
            ) /
              totalComplaints) *
              100
          )
        : 100;

    const resolutionSubscore =
      totalComplaints > 0
        ? Math.round(0.75 * rawResolutionRatePct + 0.25 * stageWeightedProgressPct)
        : 90;

    const dispatchedCount = zoneComplaints.filter(
      (c) =>
        ['Verified', 'Assigned to Department', 'Action in Progress', 'Resolved'].includes(
          c.status
        ) ||
        (c.assignedDepartment && c.assignedDepartment !== 'Unassigned')
    ).length;
    const dispatchRatePct =
      totalComplaints > 0 ? round1((dispatchedCount / totalComplaints) * 100) : 90;

    // Department Tasks linked to zone complaints
    const zoneTasks = params.tasks.filter(
      (t) =>
        complaintIdSet.has(String(t.complaintId)) ||
        (windowDays === 'all' && allZoneComplaintIdSet.has(String(t.complaintId)))
    );
    const tasksCompleted = zoneTasks.filter((t) => t.status === 'Completed').length;
    const tasksInProgress = zoneTasks.filter((t) => t.status === 'In Progress').length;
    let taskExecutionScore = 85;
    if (zoneTasks.length > 0) {
      taskExecutionScore = Math.round(
        ((tasksCompleted * 1.0 + tasksInProgress * 0.55 + (zoneTasks.length - tasksCompleted - tasksInProgress) * 0.2) /
          zoneTasks.length) *
          100
      );
    } else if (highOrCriticalCount > 0 && openComplaints > 0) {
      // Unresolved High/Critical complaints with zero formal tasks dispatched
      taskExecutionScore = 30;
    }

    // Citizen Queries linked to zone complaints
    const zoneQueries = params.queries.filter((q) =>
      allZoneComplaintIdSet.has(String(q.complaintId))
    );
    const queriesResponded = zoneQueries.filter(
      (q) => q.status === 'Responded' || q.status === 'Closed'
    ).length;
    const pendingUpdateRequests = zoneComplaints.filter(
      (c) => Boolean(c.statusUpdateRequested) && c.status !== 'Resolved'
    ).length;

    let queryResponseScore = 90;
    if (zoneQueries.length > 0) {
      const baseQ = (queriesResponded / zoneQueries.length) * 100;
      queryResponseScore = Math.round(
        clamp(baseQ - pendingUpdateRequests * 15, 0, 100)
      );
    } else if (pendingUpdateRequests > 0) {
      queryResponseScore = Math.max(35, 85 - pendingUpdateRequests * 20);
    }

    // Median resolution turnaround hours from status history
    const resolutionDurationsHours: number[] = [];
    for (const c of zoneComplaints) {
      if (c.status !== 'Resolved') continue;
      const hist = historyByComplaint.get(String(c.complaintId)) || [];
      const resEvt = hist.find((h) => h.newStatus === 'Resolved');
      const startMs = new Date(c.createdAt || 0).getTime();
      const endMs = resEvt
        ? new Date(resEvt.timestamp || c.updatedAt || c.createdAt).getTime()
        : new Date(c.updatedAt || c.createdAt).getTime();
      if (endMs >= startMs && startMs > 0) {
        resolutionDurationsHours.push(round1((endMs - startMs) / (1000 * 60 * 60)));
      }
    }
    resolutionDurationsHours.sort((a, b) => a - b);
    const medianResolutionHours =
      resolutionDurationsHours.length > 0
        ? resolutionDurationsHours[Math.floor(resolutionDurationsHours.length / 2)]
        : null;

    const administrativePerformanceScore = Math.round(
      0.4 * resolutionSubscore +
        0.25 * dispatchRatePct +
        0.2 * taskExecutionScore +
        0.15 * queryResponseScore
    );

    const resFormulaSub =
      totalComplaints > 0
        ? `Closed ${resolvedComplaints}/${totalComplaints} (${rawResolutionRatePct}%) · StageProgress ${stageWeightedProgressPct}% → ResSubscore=${resolutionSubscore}; AdminIndex = 0.40(${resolutionSubscore}) + 0.25(${Math.round(dispatchRatePct)}) + 0.20(${taskExecutionScore}) + 0.15(${queryResponseScore}) = ${administrativePerformanceScore}`
        : `0 active complaints in window → Baseline Administrative Readiness = ${administrativePerformanceScore}`;

    // =========================================================================
    // MEASURE 3: REPEATED HAZARD LOCATIONS (<= 550m Spatial Recurrence)
    // =========================================================================
    const repeatedSites = detectZoneRepeatedSites(
      zone,
      zoneComplaints,
      historyByComplaint
    );
    const repeatedSiteCount = repeatedSites.length;
    const repeatedComplaintCount = repeatedSites.reduce(
      (sum, s) => sum + s.complaintCount,
      0
    );
    const reopenedAfterResolutionCount = repeatedSites.filter(
      (s) => s.reopenedAfterResolution
    ).length;

    const recurrenceSharePct =
      totalComplaints > 0
        ? round1((repeatedComplaintCount / totalComplaints) * 100)
        : 0;

    // Penalizes repeated hazard clusters and adds a 12-pt penalty per site where hazards recurred AFTER administrative closure
    const nonRecurrenceScore =
      totalComplaints > 0
        ? Math.round(
            clamp(
              100 * (1 - repeatedComplaintCount / totalComplaints) -
                12 * reopenedAfterResolutionCount,
              0,
              100
            )
          )
        : 100;

    const repeatFormulaSub =
      totalComplaints > 0
        ? `clamp(100 × (1 - ${repeatedComplaintCount}/${totalComplaints}) - 12 × ${reopenedAfterResolutionCount} post-closure recurrences, 0, 100) = ${nonRecurrenceScore}`
        : `0 complaints in window (0 repeated sites) → 100`;

    // =========================================================================
    // MEASURE 4: AVAILABLE AIR-QUALITY TRENDS
    // =========================================================================
    const airSeries: AirReadingPoint[] = readingsForEval
      .filter((r) => typeof r.aqi === 'number' && !Number.isNaN(Number(r.aqi)))
      .map((r) => ({
        readingId: String(r.readingId),
        stationId: String(r.stationId),
        stationName: String(r.stationName),
        recordedAt: String(r.recordedAt),
        aqi: Number(r.aqi),
        pm25: Number(r.pm25 ?? 0),
        dataOrigin: String(r.dataOrigin || 'field_observation'),
      }));

    const airStationNames = Array.from(new Set(airSeries.map((s) => s.stationName)));
    let airTrendObj: ZoneScorecardItem['airQualityTrend'];

    if (airSeries.length === 0) {
      airTrendObj = {
        available: false,
        readingCount: 0,
        trendStatus: 'unavailable',
        stationNames: [],
        earliestAqi: null,
        latestAqi: null,
        aqiDelta: null,
        aqiImprovementPct: null,
        olsSlopePerReading: null,
        earliestPm25: null,
        latestPm25: null,
        direction: 'No Station',
        ambientStateScore: null,
        trendDirectionScore: null,
        score: null,
        series: [],
        formulaSubstitution:
          'No ambient air-quality station readings recorded in this zone during window — weight transparently re-allocated across observed ecological metrics.',
      };
    } else if (airSeries.length === 1) {
      const only = airSeries[0];
      const stateScore = Math.round(
        clamp(100 - Math.max(0, only.aqi - 40) * 0.55, 0, 100)
      );
      airTrendObj = {
        available: true,
        readingCount: 1,
        trendStatus: 'single_snapshot',
        stationNames: airStationNames,
        earliestAqi: only.aqi,
        latestAqi: only.aqi,
        aqiDelta: 0,
        aqiImprovementPct: 0,
        olsSlopePerReading: null,
        earliestPm25: only.pm25,
        latestPm25: only.pm25,
        direction: 'Single Reading',
        ambientStateScore: stateScore,
        trendDirectionScore: null,
        score: stateScore,
        series: airSeries,
        formulaSubstitution: `Single reading (AQI=${only.aqi}, PM2.5=${only.pm25} µg/m³) → AmbientState = clamp(100 - max(0, ${only.aqi}-40)×0.55, 0, 100) = ${stateScore} (≥2 readings needed for trend slope)`,
      };
    } else {
      const first = airSeries[0];
      const latest = airSeries[airSeries.length - 1];
      const aqiDelta = round1(latest.aqi - first.aqi); // negative = cleaner air
      const aqiImprovementPct = round1(
        ((first.aqi - latest.aqi) / Math.max(25, first.aqi)) * 100
      );
      const olsSlope = computeOlsSlope(airSeries.map((p) => p.aqi));
      const stateScore = Math.round(
        clamp(100 - Math.max(0, latest.aqi - 40) * 0.55, 0, 100)
      );
      const trendScore = Math.round(clamp(50 + 2.0 * aqiImprovementPct, 0, 100));
      const combinedAirScore = Math.round(0.5 * stateScore + 0.5 * trendScore);

      const direction: 'Improving' | 'Stable' | 'Worsening' =
        aqiDelta <= -4 ? 'Improving' : aqiDelta >= 4 ? 'Worsening' : 'Stable';

      airTrendObj = {
        available: true,
        readingCount: airSeries.length,
        trendStatus: 'multi_point_trend',
        stationNames: airStationNames,
        earliestAqi: first.aqi,
        latestAqi: latest.aqi,
        aqiDelta,
        aqiImprovementPct,
        olsSlopePerReading: olsSlope,
        earliestPm25: first.pm25,
        latestPm25: latest.pm25,
        direction,
        ambientStateScore: stateScore,
        trendDirectionScore: trendScore,
        score: combinedAirScore,
        series: airSeries,
        formulaSubstitution: `0.50 × State[AQI=${latest.aqi} → ${stateScore}] + 0.50 × Trend[AQI ${first.aqi}→${latest.aqi} (${aqiImprovementPct >= 0 ? '+' : ''}${aqiImprovementPct}% clean shift) → ${trendScore}] = ${combinedAirScore}`,
      };
    }

    // =========================================================================
    // MEASURE 5: WATER-QUALITY TRENDS
    // =========================================================================
    const waterSeries: WaterReadingPoint[] = readingsForEval
      .filter(
        (r) =>
          typeof r.dissolvedOxygenMgL === 'number' &&
          typeof r.waterPh === 'number'
      )
      .map((r) => {
        const doVal = Number(r.dissolvedOxygenMgL);
        const phVal = Number(r.waterPh);
        const turbVal = Number(r.turbidityNtu ?? 5);
        return {
          readingId: String(r.readingId),
          stationId: String(r.stationId),
          stationName: String(r.stationName),
          recordedAt: String(r.recordedAt),
          waterPh: phVal,
          dissolvedOxygenMgL: doVal,
          turbidityNtu: turbVal,
          wqi: computeReadingWqi(doVal, phVal, turbVal),
          dataOrigin: String(r.dataOrigin || 'field_observation'),
        };
      });

    const waterStationNames = Array.from(
      new Set(waterSeries.map((s) => s.stationName))
    );
    let waterTrendObj: ZoneScorecardItem['waterQualityTrend'];

    if (waterSeries.length === 0) {
      waterTrendObj = {
        available: false,
        readingCount: 0,
        trendStatus: 'unavailable',
        stationNames: [],
        earliestWqi: null,
        latestWqi: null,
        wqiDelta: null,
        olsSlopePerReading: null,
        latestPh: null,
        latestDoMgL: null,
        latestTurbidityNtu: null,
        direction: 'No Station',
        waterStateScore: null,
        trendDirectionScore: null,
        score: null,
        series: [],
        formulaSubstitution:
          'No hydrological station readings recorded in this zone during window — weight transparently re-allocated across observed ecological metrics.',
      };
    } else if (waterSeries.length === 1) {
      const only = waterSeries[0];
      const stateScore = Math.round(only.wqi);
      waterTrendObj = {
        available: true,
        readingCount: 1,
        trendStatus: 'single_snapshot',
        stationNames: waterStationNames,
        earliestWqi: only.wqi,
        latestWqi: only.wqi,
        wqiDelta: 0,
        olsSlopePerReading: null,
        latestPh: only.waterPh,
        latestDoMgL: only.dissolvedOxygenMgL,
        latestTurbidityNtu: only.turbidityNtu,
        direction: 'Single Reading',
        waterStateScore: stateScore,
        trendDirectionScore: null,
        score: stateScore,
        series: waterSeries,
        formulaSubstitution: `Single reading (DO=${only.dissolvedOxygenMgL} mg/L, pH=${only.waterPh}, Turb=${only.turbidityNtu} NTU) → WQI = ${stateScore} (≥2 readings needed for trend slope)`,
      };
    } else {
      const first = waterSeries[0];
      const latest = waterSeries[waterSeries.length - 1];
      const wqiDelta = round1(latest.wqi - first.wqi); // positive = cleaner water
      const olsSlope = computeOlsSlope(waterSeries.map((p) => p.wqi));
      const stateScore = Math.round(latest.wqi);
      const trendScore = Math.round(clamp(50 + 2.2 * wqiDelta, 0, 100));
      const combinedWaterScore = Math.round(0.5 * stateScore + 0.5 * trendScore);

      const direction: 'Improving' | 'Stable' | 'Worsening' =
        wqiDelta >= 2.5 ? 'Improving' : wqiDelta <= -2.5 ? 'Worsening' : 'Stable';

      waterTrendObj = {
        available: true,
        readingCount: waterSeries.length,
        trendStatus: 'multi_point_trend',
        stationNames: waterStationNames,
        earliestWqi: first.wqi,
        latestWqi: latest.wqi,
        wqiDelta,
        olsSlopePerReading: olsSlope,
        latestPh: latest.waterPh,
        latestDoMgL: latest.dissolvedOxygenMgL,
        latestTurbidityNtu: latest.turbidityNtu,
        direction,
        waterStateScore: stateScore,
        trendDirectionScore: trendScore,
        score: combinedWaterScore,
        series: waterSeries,
        formulaSubstitution: `0.50 × WQI_latest[DO=${latest.dissolvedOxygenMgL}, pH=${latest.waterPh}, Turb=${latest.turbidityNtu} → ${stateScore}] + 0.50 × Trend[WQI ${first.wqi}→${latest.wqi} (${wqiDelta >= 0 ? '+' : ''}${wqiDelta}) → ${trendScore}] = ${combinedWaterScore}`,
      };
    }

    // =========================================================================
    // MEASURE 6: COMMUNITY ENVIRONMENTAL PARTICIPATION
    // =========================================================================
    const zoneCampaignVols = (params.campaignParticipations || []).filter(
      (cp) => cp.zone === zone
    );
    const uniqueReporterIds = new Set([
      ...zoneComplaints.map((c) => String(c.citizenId || c.citizenName || 'anon')),
      ...zoneCampaignVols.map((cp) => String(cp.citizenId || cp.citizenName || 'vol')),
    ]);
    const uniqueReporterCount = uniqueReporterIds.size;
    const citizenReportedCount =
      zoneComplaints.filter((c) => c.dataOrigin === 'citizen_reported').length +
      zoneCampaignVols.filter((cp) => cp.attendanceStatus === 'Completed').length;
    const demonstrationCount = zoneComplaints.filter(
      (c) => c.dataOrigin === 'demonstration'
    ).length;

    const evidenceBackedCount = zoneComplaints.filter((c) => {
      const hasCoords =
        c.coordinates &&
        typeof c.coordinates.lat === 'number' &&
        typeof c.coordinates.lng === 'number';
      const hasPhotoOrTriage =
        Boolean(c.imageUrl && String(c.imageUrl).trim() !== '') ||
        Boolean(
          c.aiAssessment &&
            c.aiAssessment.classifiedCategory &&
            String(c.description || '').length >= 60
        );
      return hasCoords && hasPhotoOrTriage;
    }).length;

    const evidenceRatePct =
      totalComplaints > 0
        ? round1((evidenceBackedCount / totalComplaints) * 100)
        : zoneCampaignVols.length > 0
          ? 100
          : 0;

    const followUpCount =
      zoneQueries.length +
      zoneComplaints.filter((c) => Boolean(c.statusUpdateRequested)).length +
      zoneCampaignVols.length;

    const categoriesMonitored = new Set(zoneComplaints.map((c) => c.category)).size;

    const activeReportersSub =
      totalComplaints > 0
        ? Math.round(
            clamp(
              35 + uniqueReporterCount * 28 + citizenReportedCount * 15,
              0,
              100
            )
          )
        : 20;
    const evidenceCompletenessSub =
      totalComplaints > 0 ? Math.round(evidenceRatePct) : 50;
    const civicFollowUpSub =
      totalComplaints > 0
        ? Math.round(
            clamp(45 + followUpCount * 25 + (citizenReportedCount > 0 ? 15 : 0), 0, 100)
          )
        : 40;
    const hazardCoverageSub =
      totalComplaints > 0
        ? Math.round(clamp(40 + categoriesMonitored * 20, 0, 100))
        : 35;

    const communityParticipationScore = Math.round(
      0.35 * activeReportersSub +
        0.3 * evidenceCompletenessSub +
        0.2 * civicFollowUpSub +
        0.15 * hazardCoverageSub
    );

    const commFormulaSub = `0.35×Reporters(${activeReportersSub}) + 0.30×Evidence(${evidenceCompletenessSub}%) + 0.20×FollowUp(${civicFollowUpSub}) + 0.15×Coverage(${hazardCoverageSub}) = ${communityParticipationScore}`;

    // =========================================================================
    // HEADLINE COMPOSITE 1: ACTUAL ENVIRONMENTAL IMPROVEMENT SCORE (0-100)
    // Purely Ecological & Physical Field Outcomes — Zero Admin Ticket Inflation
    // =========================================================================
    const rawWeights = {
      freq: 0.25,
      nonRepeat: 0.25,
      air: airTrendObj.score !== null ? 0.25 : 0,
      water: waterTrendObj.score !== null ? 0.25 : 0,
    };
    const weightSum =
      rawWeights.freq + rawWeights.nonRepeat + rawWeights.air + rawWeights.water;

    const effW = {
      complaintFrequency: round1((rawWeights.freq / weightSum) * 100),
      nonRecurrence: round1((rawWeights.nonRepeat / weightSum) * 100),
      airQualityTrend: round1((rawWeights.air / weightSum) * 100),
      waterQualityTrend: round1((rawWeights.water / weightSum) * 100),
    };

    const weightedEnvSum =
      rawWeights.freq * freqScore +
      rawWeights.nonRepeat * nonRecurrenceScore +
      (airTrendObj.score !== null ? rawWeights.air * airTrendObj.score : 0) +
      (waterTrendObj.score !== null ? rawWeights.water * waterTrendObj.score : 0);

    const environmentalImprovementScore = Math.round(weightedEnvSum / weightSum);

    const renormalizedNote =
      weightSum === 1
        ? 'Full 4-domain physical coverage active (25% Frequency · 25% Non-Recurrence · 25% Air Trend · 25% Water Trend).'
        : `Sensor coverage partial (sum=${weightSum.toFixed(2)}); weights transparently re-normalized to ${effW.complaintFrequency}% Frequency, ${effW.nonRecurrence}% Non-Recurrence, ${effW.airQualityTrend}% Air, ${effW.waterQualityTrend}% Water.`;

    // =========================================================================
    // OUTCOME vs. ADMINISTRATION DIVERGENCE DIAGNOSTIC
    // =========================================================================
    const divergenceGap =
      administrativePerformanceScore - environmentalImprovementScore;

    let quadrant: DivergenceQuadrant;
    if (
      environmentalImprovementScore >= 62 &&
      administrativePerformanceScore >= 62
    ) {
      quadrant = 'True Ecological Recovery';
    } else if (
      divergenceGap >= 15 ||
      (administrativePerformanceScore >= 62 && environmentalImprovementScore < 62)
    ) {
      quadrant = 'Admin Closure Without Ecological Gain';
    } else if (
      environmentalImprovementScore >= 62 &&
      administrativePerformanceScore < 62
    ) {
      quadrant = 'Ecological Resilience / Admin Lag';
    } else {
      quadrant = 'Priority Field & Governance Deficit';
    }

    let verdictSummary = '';
    if (quadrant === 'True Ecological Recovery') {
      verdictSummary = `Administrative execution (${administrativePerformanceScore}/100) aligns with measurable physical environmental health (${environmentalImprovementScore}/100), supported by ${
        repeatedSiteCount === 0
          ? 'zero repeated hazard clusters'
          : 'controlled site recurrence'
      } and favorable ambient trends.`;
    } else if (quadrant === 'Admin Closure Without Ecological Gain') {
      verdictSummary = `Administrative workflow score (${administrativePerformanceScore}/100) exceeds physical environmental improvement (${environmentalImprovementScore}/100) by +${divergenceGap} pts: ${
        reopenedAfterResolutionCount > 0
          ? `${reopenedAfterResolutionCount} hazard site(s) recurred after prior ticket closure`
          : 'tickets are advancing administratively'
      } while ${
        airTrendObj.direction === 'Worsening'
          ? `ambient AQI worsened (${airTrendObj.earliestAqi}→${airTrendObj.latestAqi})`
          : waterTrendObj.direction === 'Worsening'
            ? `water quality WQI declined (${waterTrendObj.earliestWqi}→${waterTrendObj.latestWqi})`
            : 'field hazard pressure persists'
      }.`;
    } else if (quadrant === 'Ecological Resilience / Admin Lag') {
      verdictSummary = `Ambient ecological indicators remain relatively resilient (${environmentalImprovementScore}/100), but administrative resolution lags (${administrativePerformanceScore}/100, ${rawResolutionRatePct}% closed) with ${openComplaints} open citizen report(s) awaiting closure.`;
    } else {
      verdictSummary = `Both physical environmental conditions (${environmentalImprovementScore}/100) and administrative closure (${administrativePerformanceScore}/100, ${rawResolutionRatePct}% resolved) require urgent intervention${
        repeatedSiteCount > 0
          ? ` — ${repeatedSiteCount} chronic repeat site(s) active`
          : ''
      }.`;
    }

    const formulaLedger: FormulaAuditEntry[] = [
      {
        id: 'freq',
        metricName: '1. Environmental Complaint Frequency',
        dimension: 'Environmental Outcome',
        baseWeight: '25%',
        effectiveWeight: `${effW.complaintFrequency}% of Env Index`,
        symbolicFormula:
          '0.60 × [100 × clamp(1 - C_win / B_sat, 0, 1)] + 0.40 × clamp(50 + 50 × (C_prior - C_recent) / max(1, C_total), 0, 100)',
        liveSubstitution: freqFormulaSub,
        score: freqScore,
      },
      {
        id: 'repeat',
        metricName: '2. Repeated Hazard Non-Recurrence (≤550m)',
        dimension: 'Environmental Outcome',
        baseWeight: '25%',
        effectiveWeight: `${effW.nonRecurrence}% of Env Index`,
        symbolicFormula:
          'clamp(100 × (1 - C_repeated / C_win) - 12 × K_reopenedAfterResolution, 0, 100)',
        liveSubstitution: repeatFormulaSub,
        score: nonRecurrenceScore,
      },
      {
        id: 'air',
        metricName: '3. Available Air-Quality Trend',
        dimension: 'Environmental Outcome',
        baseWeight: '25%',
        effectiveWeight:
          airTrendObj.score !== null ? `${effW.airQualityTrend}% of Env Index` : '0% (Re-allocated)',
        symbolicFormula:
          '0.50 × clamp(100 - max(0, AQI_now - 40)×0.55, 0, 100) + 0.50 × clamp(50 + 2.0 × ((AQI_start - AQI_now)/max(25, AQI_start))×100, 0, 100)',
        liveSubstitution: airTrendObj.formulaSubstitution,
        score: airTrendObj.score,
        availabilityNote:
          airTrendObj.trendStatus === 'unavailable'
            ? 'No station in zone'
            : airTrendObj.trendStatus === 'single_snapshot'
              ? '1 snapshot recorded'
              : `${airTrendObj.readingCount} station readings`,
      },
      {
        id: 'water',
        metricName: '4. Water-Quality Trend (DO, pH, Turbidity)',
        dimension: 'Environmental Outcome',
        baseWeight: '25%',
        effectiveWeight:
          waterTrendObj.score !== null
            ? `${effW.waterQualityTrend}% of Env Index`
            : '0% (Re-allocated)',
        symbolicFormula:
          '0.50 × WQI_now(DO[45] + pH[30] + Turb[25]) + 0.50 × clamp(50 + 2.2 × (WQI_now - WQI_start), 0, 100)',
        liveSubstitution: waterTrendObj.formulaSubstitution,
        score: waterTrendObj.score,
        availabilityNote:
          waterTrendObj.trendStatus === 'unavailable'
            ? 'No station in zone'
            : waterTrendObj.trendStatus === 'single_snapshot'
              ? '1 snapshot recorded'
              : `${waterTrendObj.readingCount} station readings`,
      },
      {
        id: 'resolution',
        metricName: '5. Complaint Resolution & Admin Execution',
        dimension: 'Administrative Execution',
        baseWeight: '100% of Admin Index',
        effectiveWeight: '40% Res · 25% Dispatch · 20% Tasks · 15% Queries',
        symbolicFormula:
          '0.40 × (0.75×ResRate% + 0.25×StageProgress%) + 0.25 × DispatchRate% + 0.20 × TaskExecScore + 0.15 × QueryRespScore',
        liveSubstitution: resFormulaSub,
        score: administrativePerformanceScore,
      },
      {
        id: 'participation',
        metricName: '6. Community Environmental Participation',
        dimension: 'Community Participation',
        baseWeight: '100% of Civic Index',
        effectiveWeight: '35% Reporters · 30% Evidence · 20% Follow-Up · 15% Coverage',
        symbolicFormula:
          '0.35 × ActiveReporters + 0.30 × EvidenceCompleteness% + 0.20 × CivicFollowUp + 0.15 × HazardDomainCoverage',
        liveSubstitution: commFormulaSub,
        score: communityParticipationScore,
      },
    ];

    zoneItems.push({
      zone,
      windowLabel,
      environmentalImprovementScore,
      administrativePerformanceScore,
      communityParticipationScore,
      divergenceGap,
      quadrant,
      verdictSummary,
      complaintFrequency: {
        totalComplaints,
        openComplaints,
        highOrCriticalCount,
        recentHalfCount,
        priorHalfCount,
        ratePer30Days,
        trendDirection: freqTrendDirection,
        volumeScore,
        trajectoryScore,
        score: freqScore,
        formulaSubstitution: freqFormulaSub,
      },
      complaintResolution: {
        resolvedCount: resolvedComplaints,
        totalComplaints,
        rawResolutionRatePct,
        stageWeightedProgressPct,
        dispatchedCount,
        dispatchRatePct,
        tasksTotal: zoneTasks.length,
        tasksCompleted,
        taskExecutionScore,
        queriesTotal: zoneQueries.length,
        queriesResponded,
        pendingUpdateRequests,
        queryResponseScore,
        medianResolutionHours,
        score: resolutionSubscore,
        formulaSubstitution: resFormulaSub,
      },
      repeatedHazards: {
        clusterRadiusMeters: 550,
        repeatedSiteCount,
        repeatedComplaintCount,
        reopenedAfterResolutionCount,
        recurrenceSharePct,
        nonRecurrenceScore,
        sites: repeatedSites,
        formulaSubstitution: repeatFormulaSub,
      },
      airQualityTrend: airTrendObj,
      waterQualityTrend: waterTrendObj,
      communityParticipation: {
        uniqueReporterCount,
        citizenReportedCount,
        demonstrationCount,
        evidenceBackedCount,
        evidenceRatePct,
        followUpCount,
        categoriesMonitored,
        subscores: {
          activeReporters: activeReportersSub,
          evidenceCompleteness: evidenceCompletenessSub,
          civicFollowUp: civicFollowUpSub,
          hazardCoverage: hazardCoverageSub,
        },
        score: communityParticipationScore,
        formulaSubstitution: commFormulaSub,
      },
      effectiveEnvironmentalWeights: {
        ...effW,
        renormalizedNote,
      },
      formulaLedger,
    });
  }

  // Sort zones by lowest environmental improvement first (or alphabetical? Let's sort by environmentalImprovementScore ascending so priority zones surface clearly, or keep canonical order—let's sort by environmentalImprovementScore ascending so riskiest ecological zones are immediately visible, while UI selector preserves clean selection)
  zoneItems.sort(
    (a, b) => a.environmentalImprovementScore - b.environmentalImprovementScore
  );

  const zCount = Math.max(1, zoneItems.length);
  const avgEnv = Math.round(
    zoneItems.reduce((s, z) => s + z.environmentalImprovementScore, 0) / zCount
  );
  const avgAdmin = Math.round(
    zoneItems.reduce((s, z) => s + z.administrativePerformanceScore, 0) / zCount
  );
  const avgComm = Math.round(
    zoneItems.reduce((s, z) => s + z.communityParticipationScore, 0) / zCount
  );

  const totalComplaintsInWindow = zoneItems.reduce(
    (s, z) => s + z.complaintFrequency.totalComplaints,
    0
  );
  const totalResolvedInWindow = zoneItems.reduce(
    (s, z) => s + z.complaintResolution.resolvedCount,
    0
  );
  const overallResolutionRatePct =
    totalComplaintsInWindow > 0
      ? round1((totalResolvedInWindow / totalComplaintsInWindow) * 100)
      : 100;

  const totalRepeatedSites = zoneItems.reduce(
    (s, z) => s + z.repeatedHazards.repeatedSiteCount,
    0
  );
  const totalPostResolutionRecurrences = zoneItems.reduce(
    (s, z) => s + z.repeatedHazards.reopenedAfterResolutionCount,
    0
  );

  const quadrantCounts: Record<DivergenceQuadrant, number> = {
    'True Ecological Recovery': 0,
    'Admin Closure Without Ecological Gain': 0,
    'Ecological Resilience / Admin Lag': 0,
    'Priority Field & Governance Deficit': 0,
  };
  for (const z of zoneItems) {
    quadrantCounts[z.quadrant] += 1;
  }

  return {
    generatedAt: new Date().toISOString(),
    windowDays,
    windowLabel,
    zones: zoneItems,
    citywideSummary: {
      monitoredZoneCount: zoneItems.length,
      avgEnvironmentalImprovementScore: avgEnv,
      avgAdministrativePerformanceScore: avgAdmin,
      avgCommunityParticipationScore: avgComm,
      totalComplaintsInWindow,
      overallResolutionRatePct,
      totalRepeatedSites,
      totalPostResolutionRecurrences,
      quadrantCounts,
    },
    methodologyNotes: {
      separationPrinciple:
        'Administrative Performance (ticket closure, stage velocity, task completion, query responses) is strictly isolated from Actual Environmental Improvement (complaint arrival trajectory, ≤550m non-recurrence, ambient AQI/PM2.5 slope, and hydrological WQI slope). Closing tickets without stopping site recurrence or improving sensor trends raises the Admin score while leaving the Ecological Improvement score low.',
      repeatClusterRule:
        'Repeated hazard locations group non-rejected complaints within ≤550 meters Haversine distance inside the same zone. Sites where a new complaint arrives after an earlier complaint at the same coordinates was marked Resolved incur an additional 12-point post-closure recurrence penalty.',
      missingSensorPolicy:
        'When a geographical zone lacks ambient air or water monitoring readings in the evaluation window, EcoGuardian never fabricates trends; instead, missing sensor weights are transparently re-normalized across available observed physical indicators and explicitly annotated.',
    },
  };
}
