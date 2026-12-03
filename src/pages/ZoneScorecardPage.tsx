import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Calculator,
  Download,
  Droplets,
  Leaf,
  MapPin,
  Scale,
  Users,
  Wind,
} from 'lucide-react';
import { apiRequest, formatOriginLabel } from '../api';
import type { PageCommonProps } from '../api';
import type {
  DivergenceQuadrant,
  ScorecardWindow,
  ZoneScorecardItem,
  ZoneScorecardResponse,
} from '../types';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

function scoreToneText(score: number | null): string {
  if (score === null) return 'text-stone-400';
  if (score >= 70) return 'text-emerald-700';
  if (score >= 50) return 'text-amber-700';
  return 'text-red-700';
}

function scoreBarFill(score: number): string {
  if (score >= 70) return 'bg-emerald-600';
  if (score >= 50) return 'bg-amber-500';
  return 'bg-red-600';
}

function quadrantToneText(quadrant: DivergenceQuadrant): string {
  if (quadrant === 'True Ecological Recovery') return 'text-emerald-800';
  if (quadrant === 'Admin Closure Without Ecological Gain') return 'text-amber-800';
  if (quadrant === 'Ecological Resilience / Admin Lag') return 'text-sky-800';
  return 'text-red-800';
}

function shortZoneLabel(zone: string): string {
  return zone
    .replace(' Watershed', '')
    .replace(' Industrial Belt', '')
    .replace(' Canopy Zone', '')
    .replace(' Floodplain', '')
    .replace(' Lake Corridor', '');
}

export const ZoneScorecardPage: React.FC<PageCommonProps> = ({ user, onNavigate }) => {
  const [windowDays, setWindowDays] = useState<ScorecardWindow>('all');
  const [data, setData] = useState<ZoneScorecardResponse | null>(null);
  const [selectedZoneName, setSelectedZoneName] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [tableTab, setTableTab] = useState<'zones' | 'repeats'>('zones');
  const [repeatScope, setRepeatScope] = useState<'selected' | 'all'>('all');
  const [sensorTab, setSensorTab] = useState<'air' | 'water'>('water');
  const [zoneSearch, setZoneSearch] = useState<string>('');

  const formulaSectionRef = useRef<HTMLDivElement | null>(null);
  const sensorSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<ZoneScorecardResponse>(
      `/api/analytics/zone-scorecards?windowDays=${encodeURIComponent(windowDays)}`
    )
      .then((res) => {
        if (!active) return;
        setData(res);
        if (res.zones.length > 0) {
          setSelectedZoneName((prev) =>
            prev && res.zones.some((z) => z.zone === prev) ? prev : res.zones[0].zone
          );
        }
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err.message || 'Could not load geographical zone scorecards.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [windowDays]);

  const selectedZone: ZoneScorecardItem | null = useMemo(() => {
    if (!data || data.zones.length === 0) return null;
    return data.zones.find((z) => z.zone === selectedZoneName) || data.zones[0];
  }, [data, selectedZoneName]);

  const filteredZones = useMemo(() => {
    if (!data) return [];
    const q = zoneSearch.trim().toLowerCase();
    if (!q) return data.zones;
    return data.zones.filter(
      (z) =>
        z.zone.toLowerCase().includes(q) ||
        z.quadrant.toLowerCase().includes(q)
    );
  }, [data, zoneSearch]);

  const allRepeatedSites = useMemo(() => {
    if (!data) return [];
    if (repeatScope === 'selected' && selectedZone) {
      return selectedZone.repeatedHazards.sites;
    }
    return data.zones.flatMap((z) => z.repeatedHazards.sites);
  }, [data, repeatScope, selectedZone]);

  const handleExportCsv = () => {
    if (!data) return;
    const headers = [
      'Zone',
      'Window',
      'Actual_Environmental_Improvement_Score_100',
      'Administrative_Performance_Score_100',
      'Admin_Minus_Env_Gap',
      'Quadrant_Diagnosis',
      'Community_Participation_Score_100',
      'Complaints_In_Window',
      'Complaint_Rate_Per_30d',
      'Complaint_Frequency_Score_100',
      'Resolution_Rate_Pct',
      'Stage_Progress_Pct',
      'Repeated_Hazard_Sites_550m',
      'Post_Closure_Recurrences',
      'Non_Recurrence_Score_100',
      'Air_Trend_Direction',
      'Latest_AQI',
      'Air_Quality_Score_100',
      'Water_Trend_Direction',
      'Latest_DO_mgL',
      'Latest_WQI',
      'Water_Quality_Score_100',
      'Unique_Citizen_Reporters',
      'Evidence_Rate_Pct',
    ];

    const escapeCsv = (val: unknown) => {
      const s = val === null || val === undefined ? '' : String(val);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const rows = data.zones.map((z) =>
      [
        z.zone,
        data.windowLabel,
        z.environmentalImprovementScore,
        z.administrativePerformanceScore,
        z.divergenceGap,
        z.quadrant,
        z.communityParticipationScore,
        z.complaintFrequency.totalComplaints,
        z.complaintFrequency.ratePer30Days,
        z.complaintFrequency.score,
        z.complaintResolution.rawResolutionRatePct,
        z.complaintResolution.stageWeightedProgressPct,
        z.repeatedHazards.repeatedSiteCount,
        z.repeatedHazards.reopenedAfterResolutionCount,
        z.repeatedHazards.nonRecurrenceScore,
        z.airQualityTrend.direction,
        z.airQualityTrend.latestAqi ?? 'N/A',
        z.airQualityTrend.score ?? 'N/A',
        z.waterQualityTrend.direction,
        z.waterQualityTrend.latestDoMgL ?? 'N/A',
        z.waterQualityTrend.latestWqi ?? 'N/A',
        z.waterQualityTrend.score ?? 'N/A',
        z.communityParticipation.uniqueReporterCount,
        z.communityParticipation.evidenceRatePct,
      ]
        .map(escapeCsv)
        .join(',')
    );

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ecoguardian_zone_scorecards_${windowDays}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="max-w-[1360px] mx-auto px-6 py-10 space-y-6">
        <div className="h-16 bg-stone-200/70 rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-64 bg-white border border-stone-200 rounded-2xl p-6" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 h-96 bg-white border border-stone-200 rounded-2xl" />
          <div className="lg:col-span-7 h-96 bg-white border border-stone-200 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !data || !selectedZone) {
    return (
      <div className="max-w-[1360px] mx-auto px-6 py-12">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 space-y-3">
          <h1 className="text-xl font-bold font-display text-stone-950">
            Geographical Zone Scorecards Unavailable
          </h1>
          <p className="text-sm text-red-700">
            {error || 'No geographical zones found in the monitoring registry.'}
          </p>
          <button
            type="button"
            onClick={() => setWindowDays('all')}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
          >
            Reload Complete Registry
          </button>
        </div>
      </div>
    );
  }

  // Dual Concentric Radial Gauge Geometry
  const outerR = 58;
  const innerR = 44;
  const outerC = 2 * Math.PI * outerR;
  const innerC = 2 * Math.PI * innerR;
  const envArcOffset =
    outerC * (1 - Math.min(100, Math.max(0, selectedZone.environmentalImprovementScore)) / 100);
  const adminArcOffset =
    innerC * (1 - Math.min(100, Math.max(0, selectedZone.administrativePerformanceScore)) / 100);

  const outerStrokeColor =
    selectedZone.environmentalImprovementScore >= 70
      ? '#059669'
      : selectedZone.environmentalImprovementScore >= 50
        ? '#d97706'
        : '#dc2626';

  // Sensor Chart Data for Selected Zone
  const airSeries = selectedZone.airQualityTrend.series;
  const waterSeries = selectedZone.waterQualityTrend.series;

  const airChartData = {
    labels: airSeries.map((pt) =>
      new Date(pt.recordedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      })
    ),
    datasets: [
      {
        label: 'Ambient AQI (Lower = Cleaner)',
        data: airSeries.map((pt) => pt.aqi),
        borderColor: '#0f766e',
        backgroundColor: 'rgba(15, 118, 110, 0.12)',
        fill: true,
        tension: 0.25,
      },
      {
        label: 'PM2.5 (µg/m³)',
        data: airSeries.map((pt) => pt.pm25),
        borderColor: '#64748b',
        backgroundColor: 'transparent',
        borderDash: [4, 4],
        tension: 0.25,
      },
    ],
  };

  const waterChartData = {
    labels: waterSeries.map((pt) =>
      new Date(pt.recordedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      })
    ),
    datasets: [
      {
        label: 'Water Quality Index (WQI 0–100, Higher = Cleaner)',
        data: waterSeries.map((pt) => pt.wqi),
        borderColor: '#0284c7',
        backgroundColor: 'rgba(2, 132, 199, 0.12)',
        fill: true,
        tension: 0.25,
      },
      {
        label: 'Dissolved Oxygen × 10 (mg/L scaled)',
        data: waterSeries.map((pt) => Math.round(pt.dissolvedOxygenMgL * 10 * 10) / 10),
        borderColor: '#059669',
        backgroundColor: 'transparent',
        borderDash: [4, 4],
        tension: 0.25,
      },
    ],
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-6">
      {/* Top Executive Header & Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            Governance Accountability · Transparent Ecological & Administrative Auditing
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-950 mt-1">
            Geographical Zone Scorecards
          </h1>
          <p className="text-xs text-stone-600 mt-1">
            {data.windowLabel} · Strictly separating municipal ticket closure from measured
            physical air, water, and hazard-recurrence outcomes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="zone-scorecard-select" className="sr-only">
            Select Geographical Zone
          </label>
          <select
            id="zone-scorecard-select"
            value={selectedZone.zone}
            onChange={(e) => setSelectedZoneName(e.target.value)}
            className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-stone-900 bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700 cursor-pointer"
          >
            {data.zones.map((z) => (
              <option key={z.zone} value={z.zone}>
                {z.zone} — Env {z.environmentalImprovementScore}/100 · Admin{' '}
                {z.administrativePerformanceScore}/100
              </option>
            ))}
          </select>

          <div
            role="group"
            aria-label="Evaluation Timeframe"
            className="flex items-center p-1 bg-stone-200/70 rounded-lg"
          >
            {(
              [
                { key: 'all', label: 'All Records' },
                { key: '90', label: '90 Days' },
                { key: '30', label: '30 Days' },
              ] as Array<{ key: ScorecardWindow; label: string }>
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setWindowDays(opt.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  windowDays === opt.key
                    ? 'bg-white text-stone-950 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* ROW 1: 4-Card Executive Pillar Strip (Dual Gauge + 3 Domain Cards) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {/* Card 1: Dual-Index Outcome vs. Administration Gauge */}
        <div className="bg-white border border-stone-200 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold font-display text-stone-950">
              Outcome vs. Admin Index
            </span>
            <Scale className="w-4 h-4 text-stone-400 shrink-0" />
          </div>

          <div className="my-4 flex items-center gap-4">
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg
                viewBox="0 0 140 140"
                className="w-full h-full -rotate-90"
                aria-label={`Ecological Improvement ${selectedZone.environmentalImprovementScore} out of 100; Administrative Performance ${selectedZone.administrativePerformanceScore} out of 100`}
              >
                {/* Outer Track (Actual Environmental Improvement) */}
                <circle
                  cx="70"
                  cy="70"
                  r={outerR}
                  fill="none"
                  stroke="#e7e5e4"
                  strokeWidth="9"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={outerR}
                  fill="none"
                  stroke={outerStrokeColor}
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={outerC}
                  strokeDashoffset={envArcOffset}
                />
                {/* Inner Track (Administrative Performance) */}
                <circle
                  cx="70"
                  cy="70"
                  r={innerR}
                  fill="none"
                  stroke="#f5f5f4"
                  strokeWidth="6"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={innerR}
                  fill="none"
                  stroke="#0369a1"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={innerC}
                  strokeDashoffset={adminArcOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-3xl font-bold font-mono tabular-nums text-stone-950 leading-none">
                  {selectedZone.environmentalImprovementScore}
                </span>
                <span className="text-[11px] font-mono text-stone-500 mt-0.5">/100 Eco</span>
                <span className="text-[11px] font-semibold font-mono tabular-nums text-sky-800 mt-1">
                  Admin {selectedZone.administrativePerformanceScore}
                </span>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-2.5 text-xs">
              <div>
                <div className="text-stone-500">Admin–Eco Gap</div>
                <div
                  className={`font-mono tabular-nums font-bold flex items-center gap-1 mt-0.5 ${
                    selectedZone.divergenceGap >= 15
                      ? 'text-amber-700'
                      : selectedZone.divergenceGap <= -15
                        ? 'text-sky-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {selectedZone.divergenceGap > 0 ? (
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  ) : selectedZone.divergenceGap < 0 ? (
                    <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                  ) : null}
                  <span>
                    {selectedZone.divergenceGap > 0
                      ? `+${selectedZone.divergenceGap} Admin Lead`
                      : `${selectedZone.divergenceGap} pts`}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-stone-100">
                <div className="text-stone-500">Citywide Eco Avg</div>
                <div className="font-mono tabular-nums font-semibold text-stone-900">
                  {data.citywideSummary.avgEnvironmentalImprovementScore}/100
                </div>
              </div>

              <div>
                <div className="text-stone-500">Citywide Admin Avg</div>
                <div className="font-mono tabular-nums font-semibold text-stone-900">
                  {data.citywideSummary.avgAdministrativePerformanceScore}/100
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              formulaSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
            }
            className="w-full py-2 px-3 text-xs font-semibold text-stone-800 bg-stone-50 border border-stone-200 rounded-lg hover:bg-stone-100 flex items-center justify-between cursor-pointer"
          >
            <span>Inspect Formula Math</span>
            <ArrowRight className="w-3.5 h-3.5 text-stone-500" />
          </button>
        </div>

        {/* Card 2: Actual Environmental Improvement Pillar */}
        <div className="bg-white border border-stone-200 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Leaf className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-sm font-bold font-display text-stone-950">
                  Environmental Improvement
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-baseline gap-1">
              <span className="text-3xl font-bold font-mono tabular-nums text-stone-950">
                {selectedZone.environmentalImprovementScore}
              </span>
              <span className="text-xs font-mono text-stone-500">/100</span>
            </div>

            <div className="mt-3 h-2 w-full bg-stone-100 rounded-sm overflow-hidden">
              <div
                className={`h-full transition-all ${scoreBarFill(
                  selectedZone.environmentalImprovementScore
                )}`}
                style={{ width: `${selectedZone.environmentalImprovementScore}%` }}
              />
            </div>

            <div className="mt-4 divide-y divide-stone-100 text-xs">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Complaint Frequency ({selectedZone.complaintFrequency.ratePer30Days}/30d)
                </span>
                <span
                  className={`font-mono tabular-nums font-semibold ${scoreToneText(
                    selectedZone.complaintFrequency.score
                  )}`}
                >
                  {selectedZone.complaintFrequency.score}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Non-Recurrence ({selectedZone.repeatedHazards.repeatedSiteCount} repeat sites)
                </span>
                <span
                  className={`font-mono tabular-nums font-semibold ${scoreToneText(
                    selectedZone.repeatedHazards.nonRecurrenceScore
                  )}`}
                >
                  {selectedZone.repeatedHazards.nonRecurrenceScore}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Air-Quality Trend ({selectedZone.airQualityTrend.direction})
                </span>
                <span
                  className={`font-mono tabular-nums font-semibold ${scoreToneText(
                    selectedZone.airQualityTrend.score
                  )}`}
                >
                  {selectedZone.airQualityTrend.score ?? 'No Sensor'}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Water-Quality Trend ({selectedZone.waterQualityTrend.direction})
                </span>
                <span
                  className={`font-mono tabular-nums font-semibold ${scoreToneText(
                    selectedZone.waterQualityTrend.score
                  )}`}
                >
                  {selectedZone.waterQualityTrend.score ?? 'No Sensor'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              sensorSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
            }
            className="mt-3 pt-2 text-xs font-semibold text-emerald-800 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>Inspect Station Trends</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Card 3: Administrative Performance Pillar */}
        <div className="bg-white border border-stone-200 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-700 shrink-0" />
              <span className="text-sm font-bold font-display text-stone-950">
                Administrative Performance
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-1">
              <span className="text-3xl font-bold font-mono tabular-nums text-stone-950">
                {selectedZone.administrativePerformanceScore}
              </span>
              <span className="text-xs font-mono text-stone-500">/100</span>
            </div>

            <div className="mt-3 h-2 w-full bg-stone-100 rounded-sm overflow-hidden">
              <div
                className="h-full bg-sky-700 transition-all"
                style={{ width: `${selectedZone.administrativePerformanceScore}%` }}
              />
            </div>

            <div className="mt-4 divide-y divide-stone-100 text-xs">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Resolution Rate ({selectedZone.complaintResolution.resolvedCount}/
                  {selectedZone.complaintResolution.totalComplaints} ·{' '}
                  {selectedZone.complaintResolution.rawResolutionRatePct}%)
                </span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {selectedZone.complaintResolution.score}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Verification & Dispatch ({selectedZone.complaintResolution.dispatchedCount}/
                  {selectedZone.complaintResolution.totalComplaints})
                </span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {Math.round(selectedZone.complaintResolution.dispatchRatePct)}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Remediation Tasks ({selectedZone.complaintResolution.tasksCompleted}/
                  {selectedZone.complaintResolution.tasksTotal} done)
                </span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {selectedZone.complaintResolution.taskExecutionScore}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Query Responsiveness ({selectedZone.complaintResolution.queriesResponded}/
                  {selectedZone.complaintResolution.queriesTotal})
                </span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {selectedZone.complaintResolution.queryResponseScore}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate(user?.role === 'admin' ? 'admin' : 'track')}
            className="mt-3 pt-2 text-xs font-semibold text-sky-800 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>
              {user?.role === 'admin' ? 'Open Admin Dispatch' : 'Audit Complaint Timelines'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Card 4: Community Environmental Participation Pillar */}
        <div className="bg-white border border-stone-200 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700 shrink-0" />
              <span className="text-sm font-bold font-display text-stone-950">
                Community Participation
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-1">
              <span className="text-3xl font-bold font-mono tabular-nums text-stone-950">
                {selectedZone.communityParticipationScore}
              </span>
              <span className="text-xs font-mono text-stone-500">/100</span>
            </div>

            <div className="mt-3 h-2 w-full bg-stone-100 rounded-sm overflow-hidden">
              <div
                className="h-full bg-teal-600 transition-all"
                style={{ width: `${selectedZone.communityParticipationScore}%` }}
              />
            </div>

            <div className="mt-4 divide-y divide-stone-100 text-xs">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Active Reporters ({selectedZone.communityParticipation.uniqueReporterCount}{' '}
                  citizens)
                </span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {selectedZone.communityParticipation.subscores.activeReporters}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Evidence Quality ({selectedZone.communityParticipation.evidenceRatePct}%)
                </span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {selectedZone.communityParticipation.subscores.evidenceCompleteness}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Civic Follow-Up ({selectedZone.communityParticipation.followUpCount} inquiries)
                </span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {selectedZone.communityParticipation.subscores.civicFollowUp}
                </span>
              </div>

              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-stone-600">
                  Hazard Coverage ({selectedZone.communityParticipation.categoriesMonitored}/5
                  domains)
                </span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {selectedZone.communityParticipation.subscores.hazardCoverage}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="mt-3 pt-2 text-xs font-semibold text-teal-800 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>Submit Citizen Field Report</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Selected Zone Diagnostic Banner (Distinguishing Admin Closure vs. Ecological Reality) */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-stone-950">{selectedZone.zone}</span>
            <span aria-hidden="true" className="text-stone-400">
              ·
            </span>
            <span className={`font-semibold ${quadrantToneText(selectedZone.quadrant)}`}>
              {selectedZone.quadrant}
            </span>
            <span aria-hidden="true" className="text-stone-400">
              ·
            </span>
            <span className="text-stone-500">
              {selectedZone.effectiveEnvironmentalWeights.renormalizedNote}
            </span>
          </div>
          <p className="text-sm text-stone-700 leading-relaxed">
            {selectedZone.verdictSummary}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('map')}
          className="px-3.5 py-2 text-xs font-semibold text-stone-800 bg-stone-50 border border-stone-200 rounded-lg hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Inspect Zone on Map →
        </button>
      </div>

      {/* ROW 2: 2-Column Analytical Grid — Quadrant Matrix (Left) + Zone & Repeat Sites Table (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: 3x3 Outcome vs. Administration Diagnostic Matrix */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <h2 className="text-base font-bold font-display text-stone-950">
              Outcome vs. Administration Matrix
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              X-axis plots Administrative Performance (0–100); Y-axis plots Actual Environmental
              Improvement (0–100). Exposes paper ticket closure when X is high and Y is low.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-7">
              <div className="relative aspect-square w-full max-w-[290px] mx-auto select-none">
                <svg viewBox="0 0 300 300" className="w-full h-full">
                  {/* 3x3 Background Quadrant Cells */}
                  {/* Top Row: High Ecological Improvement (Y: 67..100 -> svg y 20..100) */}
                  <rect x="40" y="20" width="80" height="80" fill="#e0f2fe" opacity="0.7" />
                  <rect x="120" y="20" width="80" height="80" fill="#d1fae5" opacity="0.65" />
                  <rect x="200" y="20" width="80" height="80" fill="#a7f3d0" opacity="0.8" />

                  {/* Middle Row: Moderate Ecological Improvement (Y: 34..66 -> svg y 100..180) */}
                  <rect x="40" y="100" width="80" height="80" fill="#fee2e2" opacity="0.55" />
                  <rect x="120" y="100" width="80" height="80" fill="#fef3c7" opacity="0.65" />
                  <rect x="200" y="100" width="80" height="80" fill="#fde68a" opacity="0.65" />

                  {/* Bottom Row: Low Ecological Improvement (Y: 0..33 -> svg y 180..260) */}
                  <rect x="40" y="180" width="80" height="80" fill="#fecaca" opacity="0.75" />
                  <rect x="120" y="180" width="80" height="80" fill="#fed7aa" opacity="0.8" />
                  <rect x="200" y="180" width="80" height="80" fill="#fdba74" opacity="0.85" />

                  {/* Grid Hairlines */}
                  <line x1="120" y1="20" x2="120" y2="260" stroke="#ffffff" strokeWidth="1.5" />
                  <line x1="200" y1="20" x2="200" y2="260" stroke="#ffffff" strokeWidth="1.5" />
                  <line x1="40" y1="100" x2="280" y2="100" stroke="#ffffff" strokeWidth="1.5" />
                  <line x1="40" y1="180" x2="280" y2="180" stroke="#ffffff" strokeWidth="1.5" />

                  {/* Axes */}
                  <line x1="40" y1="260" x2="284" y2="260" stroke="#57534e" strokeWidth="1.5" />
                  <line x1="40" y1="260" x2="40" y2="16" stroke="#57534e" strokeWidth="1.5" />

                  {/* Axis Labels */}
                  <text x="160" y="290" textAnchor="middle" className="fill-stone-600 text-[10px] font-semibold">
                    Administrative Performance (0 → 100)
                  </text>
                  <text
                    x="13"
                    y="140"
                    textAnchor="middle"
                    transform="rotate(-90 13 140)"
                    className="fill-stone-600 text-[10px] font-semibold"
                  >
                    Actual Ecological Gain (0 → 100)
                  </text>

                  {/* Corner Regime Labels */}
                  <text x="274" y="34" textAnchor="end" className="fill-emerald-900 text-[8.5px] font-semibold">
                    True Recovery
                  </text>
                  <text x="274" y="252" textAnchor="end" className="fill-amber-950 text-[8.5px] font-semibold">
                    Paper Closure Risk
                  </text>
                  <text x="46" y="252" textAnchor="start" className="fill-red-950 text-[8.5px] font-semibold">
                    Dual Deficit
                  </text>

                  {/* Plotted Geographical Zones */}
                  {data.zones.map((z) => {
                    const cx = 40 + (z.administrativePerformanceScore / 100) * 240;
                    const cy = 260 - (z.environmentalImprovementScore / 100) * 240;
                    const isSelected = z.zone === selectedZone.zone;
                    const dotFill =
                      z.quadrant === 'True Ecological Recovery'
                        ? '#047857'
                        : z.quadrant === 'Admin Closure Without Ecological Gain'
                          ? '#b45309'
                          : z.quadrant === 'Ecological Resilience / Admin Lag'
                            ? '#0369a1'
                            : '#b91c1c';

                    return (
                      <g
                        key={z.zone}
                        onClick={() => setSelectedZoneName(z.zone)}
                        className="cursor-pointer"
                      >
                        {isSelected && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r="11"
                            fill="none"
                            stroke="#1c1917"
                            strokeWidth="2"
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isSelected ? '6.5' : '5.5'}
                          fill={dotFill}
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                        <text
                          x={cx > 225 ? cx - 8 : cx + 8}
                          y={cy - 6}
                          textAnchor={cx > 225 ? 'end' : 'start'}
                          className="fill-stone-900 text-[9px] font-semibold"
                        >
                          {shortZoneLabel(z.zone)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Matrix Legend / Clickable Zone Selector */}
            <div className="sm:col-span-5 space-y-2">
              <div className="text-xs font-semibold text-stone-800">
                Zone Coordinates (Admin, Eco)
              </div>
              <div className="divide-y divide-stone-100">
                {data.zones.map((z) => {
                  const active = z.zone === selectedZone.zone;
                  return (
                    <button
                      key={z.zone}
                      type="button"
                      onClick={() => setSelectedZoneName(z.zone)}
                      className={`w-full py-2 px-2 text-left rounded-md transition-colors cursor-pointer ${
                        active ? 'bg-stone-100' : 'hover:bg-stone-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-stone-900 truncate">
                          {shortZoneLabel(z.zone)}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-stone-700 shrink-0">
                          ({z.administrativePerformanceScore}, {z.environmentalImprovementScore})
                        </span>
                      </div>
                      <div className={`text-[11px] mt-0.5 ${quadrantToneText(z.quadrant)}`}>
                        {z.quadrant}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Multi-Zone Scorecard & Repeated Hazard Locations Registry */}
        <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display text-stone-950">
                Zone Comparison & Chronic Recurrence Registry
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Click any zone row to inspect its live station trends and formula substitutions
              </p>
            </div>

            <div className="flex items-center p-1 bg-stone-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setTableTab('zones')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  tableTab === 'zones'
                    ? 'bg-white text-stone-950 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                All Zones ({data.zones.length})
              </button>
              <button
                type="button"
                onClick={() => setTableTab('repeats')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  tableTab === 'repeats'
                    ? 'bg-white text-stone-950 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Repeated Hazard Sites ({data.citywideSummary.totalRepeatedSites})
              </button>
            </div>
          </div>

          {/* 4 Summary Metric Blocks (Matching Reference Overview Counters) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl text-center">
              <div className="text-[11px] text-stone-500">Complaints in Window</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-stone-950">
                {data.citywideSummary.totalComplaintsInWindow}
              </div>
            </div>
            <div className="p-3 bg-emerald-50/60 border border-emerald-200/70 rounded-xl text-center">
              <div className="text-[11px] text-emerald-900">True Recovery Zones</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-800">
                {data.citywideSummary.quadrantCounts['True Ecological Recovery']}
              </div>
            </div>
            <div className="p-3 bg-sky-50/60 border border-sky-200/70 rounded-xl text-center">
              <div className="text-[11px] text-sky-900">City Resolution Rate</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-sky-800">
                {data.citywideSummary.overallResolutionRatePct}%
              </div>
            </div>
            <div className="p-3 bg-red-50/60 border border-red-200/70 rounded-xl text-center">
              <div className="text-[11px] text-red-900">Post-Closure Repeats</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-red-700">
                {data.citywideSummary.totalPostResolutionRecurrences}
              </div>
            </div>
          </div>

          {tableTab === 'zones' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <input
                  type="search"
                  value={zoneSearch}
                  onChange={(e) => setZoneSearch(e.target.value)}
                  placeholder="Filter zones by name or governance diagnosis..."
                  className="w-full sm:w-72 px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-700"
                />
                <span className="text-[11px] text-stone-500 font-mono tabular-nums">
                  Showing {filteredZones.length} of {data.zones.length}
                </span>
              </div>

              <div className="overflow-x-auto border border-stone-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-semibold">
                      <th className="py-2.5 px-3">Geographical Zone</th>
                      <th className="py-2.5 px-2.5 text-right">Freq /30d</th>
                      <th className="py-2.5 px-2.5 text-right">Res Rate</th>
                      <th className="py-2.5 px-2.5 text-right">Repeats</th>
                      <th className="py-2.5 px-2.5">Air Trend</th>
                      <th className="py-2.5 px-2.5">Water Trend</th>
                      <th className="py-2.5 px-2.5 text-right">Civic</th>
                      <th className="py-2.5 px-2.5 text-right">Admin</th>
                      <th className="py-2.5 px-3 text-right">Eco Gain</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {filteredZones.map((z) => {
                      const isSel = z.zone === selectedZone.zone;
                      return (
                        <tr
                          key={z.zone}
                          onClick={() => setSelectedZoneName(z.zone)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-emerald-50/60' : 'hover:bg-stone-50'
                          }`}
                        >
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-stone-900">{z.zone}</div>
                            <div className={`text-[11px] ${quadrantToneText(z.quadrant)}`}>
                              {z.quadrant}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-stone-700">
                            {z.complaintFrequency.ratePer30Days}
                            <span className="text-stone-400">
                              {' '}
                              ({z.complaintFrequency.totalComplaints})
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-stone-800">
                            {z.complaintResolution.rawResolutionRatePct}%
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                            <span
                              className={
                                z.repeatedHazards.reopenedAfterResolutionCount > 0
                                  ? 'font-bold text-red-700'
                                  : 'text-stone-700'
                              }
                            >
                              {z.repeatedHazards.repeatedSiteCount}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 text-stone-700">
                            <span
                              className={
                                z.airQualityTrend.direction === 'Improving'
                                  ? 'text-emerald-700 font-medium'
                                  : z.airQualityTrend.direction === 'Worsening'
                                    ? 'text-red-700 font-medium'
                                    : 'text-stone-600'
                              }
                            >
                              {z.airQualityTrend.direction}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 text-stone-700">
                            <span
                              className={
                                z.waterQualityTrend.direction === 'Improving'
                                  ? 'text-emerald-700 font-medium'
                                  : z.waterQualityTrend.direction === 'Worsening'
                                    ? 'text-red-700 font-medium'
                                    : 'text-stone-600'
                              }
                            >
                              {z.waterQualityTrend.direction}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-stone-700">
                            {z.communityParticipationScore}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-sky-800">
                            {z.administrativePerformanceScore}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${scoreToneText(
                              z.environmentalImprovementScore
                            )}`}
                          >
                            {z.environmentalImprovementScore}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-stone-600">
                  Spatial clustering threshold: <strong>≤550 meters Haversine</strong> (≥2 reports
                  at identical site)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRepeatScope('all')}
                    className={`underline cursor-pointer ${
                      repeatScope === 'all'
                        ? 'font-bold text-emerald-900'
                        : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    All Zones
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setRepeatScope('selected')}
                    className={`underline cursor-pointer ${
                      repeatScope === 'selected'
                        ? 'font-bold text-emerald-900'
                        : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    {shortZoneLabel(selectedZone.zone)} Only
                  </button>
                </div>
              </div>

              {allRepeatedSites.length === 0 ? (
                <div className="p-6 border border-stone-200 rounded-xl text-center space-y-2">
                  <div className="text-sm font-semibold text-stone-900">
                    Zero Repeated Hazard Locations Detected
                  </div>
                  <p className="text-xs text-stone-600">
                    No multiple complaints fall within a 550-meter radius for this selection during
                    the active timeframe.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-stone-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-semibold">
                        <th className="py-2.5 px-3">Recurring Site & Coordinates</th>
                        <th className="py-2.5 px-2.5">Hazard</th>
                        <th className="py-2.5 px-2.5 text-right">Reports (Closed/Open)</th>
                        <th className="py-2.5 px-2.5">Recurrence Pattern</th>
                        <th className="py-2.5 px-3">Linked Complaints</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {allRepeatedSites.map((site) => (
                        <tr key={site.siteId} className="hover:bg-stone-50">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-stone-900 flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                              <span>{site.locationLabel}</span>
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-stone-500 mt-0.5">
                              {site.zone} · {site.center.lat.toFixed(4)},{' '}
                              {site.center.lng.toFixed(4)}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-stone-700">
                            {site.dominantCategory}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-stone-800">
                            {site.complaintCount} ({site.resolvedCount} closed ·{' '}
                            {site.unresolvedCount} open)
                          </td>
                          <td className="py-2.5 px-2.5">
                            {site.reopenedAfterResolution ? (
                              <span className="font-semibold text-red-700">
                                Reopened After Closure
                              </span>
                            ) : (
                              <span className="text-amber-800 font-medium">
                                Concurrent Cluster
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap gap-1.5 font-mono">
                              {site.complaintIds.map((cid) => (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => onNavigate('track', cid)}
                                  className="text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
                                >
                                  {cid}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ROW 3: Sensor Time-Series Trends (Left) + Transparent Formula & Live Substitution Ledger (Right) */}
      <div
        ref={sensorSectionRef}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Left: Available Air & Water Quality Trends */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display text-stone-950">
                Available Sensor Trends — {shortZoneLabel(selectedZone.zone)}
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Recorded physical station measurements used in the Ecological Improvement Index
              </p>
            </div>

            <div className="flex items-center p-1 bg-stone-100 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setSensorTab('water')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  sensorTab === 'water'
                    ? 'bg-white text-stone-950 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Droplets className="w-3.5 h-3.5 text-sky-700" />
                <span>Water</span>
              </button>
              <button
                type="button"
                onClick={() => setSensorTab('air')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  sensorTab === 'air'
                    ? 'bg-white text-stone-950 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Wind className="w-3.5 h-3.5 text-teal-700" />
                <span>Air</span>
              </button>
            </div>
          </div>

          {sensorTab === 'air' ? (
            !selectedZone.airQualityTrend.available ? (
              <div className="p-6 border border-stone-200 rounded-xl space-y-2 text-xs text-stone-600">
                <div className="font-semibold text-stone-900">
                  No Ambient Air Station Readings in {selectedZone.zone}
                </div>
                <p>
                  EcoGuardian does not extrapolate synthetic air trends where sensors are absent.
                  The 25% Air weight is transparently re-allocated across observed physical
                  measures.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('risk-analysis')}
                  className="font-semibold text-emerald-800 underline cursor-pointer"
                >
                  Inspect Station Network →
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl">
                    <div className="text-stone-500">Latest AQI</div>
                    <div className="mt-1 text-lg font-bold font-mono tabular-nums text-stone-950">
                      {selectedZone.airQualityTrend.latestAqi}
                    </div>
                  </div>
                  <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl">
                    <div className="text-stone-500">AQI Shift</div>
                    <div
                      className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                        (selectedZone.airQualityTrend.aqiDelta ?? 0) < 0
                          ? 'text-emerald-700'
                          : (selectedZone.airQualityTrend.aqiDelta ?? 0) > 0
                            ? 'text-red-700'
                            : 'text-stone-800'
                      }`}
                    >
                      {(selectedZone.airQualityTrend.aqiDelta ?? 0) > 0 ? '+' : ''}
                      {selectedZone.airQualityTrend.aqiDelta ?? 0}
                    </div>
                  </div>
                  <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl">
                    <div className="text-stone-500">Air Score</div>
                    <div
                      className={`mt-1 text-lg font-bold font-mono tabular-nums ${scoreToneText(
                        selectedZone.airQualityTrend.score
                      )}`}
                    >
                      {selectedZone.airQualityTrend.score}/100
                    </div>
                  </div>
                </div>

                {airSeries.length >= 2 ? (
                  <div className="h-56">
                    <Line
                      data={airChartData}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { position: 'bottom' } },
                      }}
                    />
                  </div>
                ) : (
                  <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-600">
                    Single baseline reading recorded ({airSeries[0]?.aqi} AQI). At least 2
                    chronological readings are required to plot a directional slope.
                  </div>
                )}

                <div className="text-[11px] text-stone-500 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                  <span>
                    Station: {selectedZone.airQualityTrend.stationNames.join(', ')}
                  </span>
                  <span>
                    Provenance: {formatOriginLabel(airSeries[airSeries.length - 1]?.dataOrigin)}
                  </span>
                </div>
              </div>
            )
          ) : !selectedZone.waterQualityTrend.available ? (
            <div className="p-6 border border-stone-200 rounded-xl space-y-2 text-xs text-stone-600">
              <div className="font-semibold text-stone-900">
                No Hydrological Readings in {selectedZone.zone}
              </div>
              <p>
                EcoGuardian does not fabricate water trends where gauges are absent. The 25% Water
                weight is transparently re-allocated across available physical indicators.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('risk-analysis')}
                className="font-semibold text-emerald-800 underline cursor-pointer"
              >
                Inspect Station Network →
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl">
                  <div className="text-stone-500">DO / pH</div>
                  <div className="mt-1 text-base font-bold font-mono tabular-nums text-stone-950">
                    {selectedZone.waterQualityTrend.latestDoMgL} mg/L ·{' '}
                    {selectedZone.waterQualityTrend.latestPh}
                  </div>
                </div>
                <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl">
                  <div className="text-stone-500">WQI Shift</div>
                  <div
                    className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                      (selectedZone.waterQualityTrend.wqiDelta ?? 0) > 0
                        ? 'text-emerald-700'
                        : (selectedZone.waterQualityTrend.wqiDelta ?? 0) < 0
                          ? 'text-red-700'
                          : 'text-stone-800'
                    }`}
                  >
                    {(selectedZone.waterQualityTrend.wqiDelta ?? 0) > 0 ? '+' : ''}
                    {selectedZone.waterQualityTrend.wqiDelta ?? 0}
                  </div>
                </div>
                <div className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl">
                  <div className="text-stone-500">Water Score</div>
                  <div
                    className={`mt-1 text-lg font-bold font-mono tabular-nums ${scoreToneText(
                      selectedZone.waterQualityTrend.score
                    )}`}
                  >
                    {selectedZone.waterQualityTrend.score}/100
                  </div>
                </div>
              </div>

              {waterSeries.length >= 2 ? (
                <div className="h-56">
                  <Line
                    data={waterChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { position: 'bottom' } },
                    }}
                  />
                </div>
              ) : (
                <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-600">
                  Single hydrological reading recorded (WQI {waterSeries[0]?.wqi}). At least 2
                  chronological readings are required to plot a directional slope.
                </div>
              )}

              <div className="text-[11px] text-stone-500 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                <span>
                  Station: {selectedZone.waterQualityTrend.stationNames.join(', ')}
                </span>
                <span>
                  Provenance: {formatOriginLabel(waterSeries[waterSeries.length - 1]?.dataOrigin)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right: Transparent Formula & Live Substitution Ledger */}
        <div
          ref={formulaSectionRef}
          className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-stone-200">
            <div>
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-emerald-800" />
                <h2 className="text-base font-bold font-display text-stone-950">
                  Transparent Formulas & Live Substitution Ledger — {selectedZone.zone}
                </h2>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Every score is reproducible by hand from live database counts and station readings
              </p>
            </div>
          </div>

          <div className="divide-y divide-stone-200">
            {selectedZone.formulaLedger.map((entry) => (
              <div key={entry.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-stone-950">{entry.metricName}</span>
                    <span aria-hidden="true" className="text-stone-300">
                      ·
                    </span>
                    <span
                      className={
                        entry.dimension === 'Environmental Outcome'
                          ? 'text-emerald-800 font-medium'
                          : entry.dimension === 'Administrative Execution'
                            ? 'text-sky-800 font-medium'
                            : 'text-teal-800 font-medium'
                      }
                    >
                      {entry.dimension}
                    </span>
                    <span aria-hidden="true" className="text-stone-300">
                      ·
                    </span>
                    <span className="text-stone-500">{entry.effectiveWeight}</span>
                    {entry.availabilityNote && (
                      <>
                        <span aria-hidden="true" className="text-stone-300">
                          ·
                        </span>
                        <span className="text-stone-500">{entry.availabilityNote}</span>
                      </>
                    )}
                  </div>

                  <span
                    className={`font-mono tabular-nums font-bold ${scoreToneText(entry.score)}`}
                  >
                    {entry.score !== null ? `${entry.score}/100` : 'Re-allocated'}
                  </span>
                </div>

                <div className="text-[11px] font-mono text-stone-500 break-words">
                  Formula: {entry.symbolicFormula}
                </div>
                <div className="p-2.5 bg-stone-50 border border-stone-200/80 rounded-lg text-[11px] font-mono tabular-nums text-stone-800 break-words">
                  Live Input: {entry.liveSubstitution}
                </div>
              </div>
            ))}
          </div>

          {/* Methodological Safeguards Summary */}
          <div className="pt-4 border-t border-stone-200 space-y-2 text-xs text-stone-600 leading-relaxed">
            <p>
              <strong className="text-stone-900">Governance Separation Rule:</strong>{' '}
              {data.methodologyNotes.separationPrinciple}
            </p>
            <p>
              <strong className="text-stone-900">Chronic Recurrence Rule:</strong>{' '}
              {data.methodologyNotes.repeatClusterRule}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
