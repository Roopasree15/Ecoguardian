import React, { useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line, Doughnut, Bar } from 'react-chartjs-2';
import { AlertTriangle, FileSpreadsheet, Info } from 'lucide-react';
import { apiRequest, formatOriginLabel } from '../api';
import type { PageCommonProps } from '../api';
import { MONITORED_ZONES } from '../types';
import type {
  AlertItem,
  EnvironmentalReading,
  HotspotCluster,
  ZoneRiskSummary,
} from '../types';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export const DashboardPage: React.FC<PageCommonProps> = ({ onNavigate }) => {
  const [selectedZone, setSelectedZone] = useState<string>('All');
  const [stats, setStats] = useState<any>(null);
  const [trends, setTrends] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest(`/api/dashboard/stats?zone=${encodeURIComponent(selectedZone)}`),
      apiRequest(`/api/dashboard/trends?zone=${encodeURIComponent(selectedZone)}`),
    ])
      .then(([sRes, tRes]) => {
        setStats(sRes);
        setTrends(tRes);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [selectedZone]);

  if (loading || !stats || !trends) {
    return (
      <div className="max-w-[1360px] mx-auto px-6 py-12 text-sm text-stone-500">
        Loading environmental intelligence telemetry from database...
      </div>
    );
  }

  const monthlySeries: Array<any> = trends.monthlySeries || [];
  const zoneMatrix: ZoneRiskSummary[] = stats.zoneRiskMatrix || [];

  // 1. Environmental Complaint Trends (Line)
  const trendChartData = {
    labels: monthlySeries.map((m) => m.month),
    datasets: [
      {
        label: 'Total Reported Issues',
        data: monthlySeries.map((m) => m.total),
        borderColor: '#065f46',
        backgroundColor: 'rgba(5, 150, 105, 0.14)',
        fill: true,
        tension: 0.3,
      },
      {
        label: 'Resolved Issues',
        data: monthlySeries.map((m) => m.resolved),
        borderColor: '#0284c7',
        backgroundColor: 'transparent',
        borderDash: [4, 4],
        tension: 0.3,
      },
    ],
  };

  // 2. Hazard Category Distribution (Doughnut)
  const categoryData = {
    labels: [
      'Air Pollution',
      'Water Pollution',
      'Waste Pollution',
      'Flooding & Waterlogging',
      'Vegetation Loss',
    ],
    datasets: [
      {
        data: [
          stats.totals.air,
          stats.totals.water,
          stats.totals.waste,
          stats.totals.flooding,
          stats.totals.vegetation,
        ],
        backgroundColor: ['#475569', '#0284c7', '#d97706', '#1d4ed8', '#15803d'],
        borderWidth: 1,
      },
    ],
  };

  // 3. Complaint Severity Distribution (Bar)
  const severityData = {
    labels: ['Critical', 'High', 'Moderate', 'Low'],
    datasets: [
      {
        label: 'Complaints by Priority',
        data: [
          stats.bySeverity.Critical,
          stats.bySeverity.High,
          stats.bySeverity.Moderate,
          stats.bySeverity.Low,
        ],
        backgroundColor: ['#dc2626', '#ea580c', '#d97706', '#059669'],
        borderRadius: 6,
      },
    ],
  };

  // 4. Zone-wise Environmental Hotspot & Risk Analysis (Horizontal Bar)
  const zoneHotspotData = {
    labels: zoneMatrix.map((z) => z.zone),
    datasets: [
      {
        label: 'Composite Environmental Risk Score (0–100)',
        data: zoneMatrix.map((z) => z.riskScore),
        backgroundColor: '#065f46',
        borderRadius: 6,
      },
    ],
  };

  // 5. Complaint Resolution Pipeline Statistics (Bar)
  const resolutionStatusLabels = Object.keys(stats.byStatus || {});
  const resolutionData = {
    labels: resolutionStatusLabels,
    datasets: [
      {
        label: 'Workflow Stage Count',
        data: resolutionStatusLabels.map((k) => stats.byStatus[k]),
        backgroundColor: '#0d9488',
        borderRadius: 6,
      },
    ],
  };

  // 6. Monthly Environmental Issue Trends by Domain (Stacked Bar)
  const monthlyDomainData = {
    labels: monthlySeries.map((m) => m.month),
    datasets: [
      {
        label: 'Water',
        data: monthlySeries.map((m) => m.water),
        backgroundColor: '#0284c7',
      },
      {
        label: 'Air',
        data: monthlySeries.map((m) => m.air),
        backgroundColor: '#475569',
      },
      {
        label: 'Waste',
        data: monthlySeries.map((m) => m.waste),
        backgroundColor: '#d97706',
      },
      {
        label: 'Flooding & Canopy',
        data: monthlySeries.map((m) => m.other),
        backgroundColor: '#15803d',
      },
    ],
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-10 space-y-10">
      {/* Header & Zone Filter */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            Environmental Intelligence & Analytics Platform
          </div>
          <h1 className="text-3xl font-bold font-display text-stone-950 mt-1">
            Environmental Monitoring Dashboard
          </h1>
          <p className="text-xs text-stone-600 mt-1">
            Citizen-Reported Records: {stats.dataOriginBreakdown.citizenReported} · Demonstration
            Baseline Records: {stats.dataOriginBreakdown.demonstrationBaseline}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-stone-700">Filter by Zone:</label>
          <select
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value)}
            className="px-3.5 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
          >
            <option value="All">All Monitored Zones</option>
            {(stats.availableZones || MONITORED_ZONES).map((z: string) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onNavigate('zone-scorecard')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Zone Scorecards →
          </button>
          <button
            type="button"
            onClick={() => onNavigate('risk-analysis')}
            className="px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect Formula & Stations →
          </button>
        </div>
      </div>

      {/* All 9 Required Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Complaints', value: stats.totals.total, tone: 'text-stone-950' },
          { label: 'Pending Action', value: stats.totals.pending, tone: 'text-amber-700' },
          { label: 'Resolved Issues', value: stats.totals.resolved, tone: 'text-emerald-700' },
          { label: 'High-Priority / Critical', value: stats.totals.highPriority, tone: 'text-red-700' },
          { label: 'Composite Risk Score', value: `${stats.overallRiskScore}/100`, tone: 'text-emerald-950' },
          { label: 'Air Pollution Reports', value: stats.totals.air, tone: 'text-stone-900' },
          { label: 'Water Pollution Reports', value: stats.totals.water, tone: 'text-sky-800' },
          { label: 'Waste Pollution Reports', value: stats.totals.waste, tone: 'text-amber-800' },
          { label: 'Flooding Reports', value: stats.totals.flooding, tone: 'text-blue-800' },
          { label: 'Vegetation Loss Reports', value: stats.totals.vegetation, tone: 'text-emerald-800' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-stone-200 rounded-xl p-5">
            <div className="text-xs text-stone-500">{kpi.label}</div>
            <div className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Plain-Language Database Environmental Briefing */}
      <div className="bg-white border border-stone-200 rounded-2xl p-7 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold font-display text-stone-950">
            Plain-Language Environmental Registry Briefing
          </h2>
          <span className="text-xs text-stone-500">Generated from live database records</span>
        </div>
        <ul className="space-y-2 text-sm text-stone-700 leading-relaxed">
          {(stats.briefing || []).map((line: string, idx: number) => (
            <li key={idx}>· {line}</li>
          ))}
        </ul>
      </div>

      {/* 6 Chart.js Data Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold font-display text-stone-950">
            01. Environmental Complaint & Resolution Trends
          </h3>
          <div className="h-64">
            <Line
              data={trendChartData}
              options={{ responsive: true, maintainAspectRatio: false }}
            />
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold font-display text-stone-950">
            02. Hazard Category Distribution
          </h3>
          <div className="h-64 flex items-center justify-center">
            <Doughnut
              data={categoryData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'right' } },
              }}
            />
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold font-display text-stone-950">
            03. Complaint Severity Distribution
          </h3>
          <div className="h-64">
            <Bar
              data={severityData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
              }}
            />
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold font-display text-stone-950">
            04. Zone-Wise Environmental Risk & Hotspot Score (0–100)
          </h3>
          <div className="h-64">
            <Bar
              data={zoneHotspotData}
              options={{
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                scales: { x: { max: 100 } },
                plugins: { legend: { display: false } },
              }}
            />
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold font-display text-stone-950">
            05. Complaint Resolution Workflow Statistics
          </h3>
          <div className="h-64">
            <Bar
              data={resolutionData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
              }}
            />
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold font-display text-stone-950">
            06. Monthly Issue Composition by Hazard Domain
          </h3>
          <div className="h-64">
            <Bar
              data={monthlyDomainData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: { x: { stacked: true }, y: { stacked: true } },
              }}
            />
          </div>
        </div>
      </div>

      {/* Zone-Based Risk Matrix Table */}
      <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold font-display text-stone-950">
              Zone-Based Environmental Risk Matrix (0–100 Scale)
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Composite score = Complaint Severity [max 40] + Spatial Hotspot Density [max 25] +
              Station Sensor Deviation [max 35]
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                <th className="py-3 px-5">Watershed / Zone</th>
                <th className="py-3 px-4 text-right">Risk Score</th>
                <th className="py-3 px-4">Risk Classification</th>
                <th className="py-3 px-4">Dominant Hazard</th>
                <th className="py-3 px-4 text-right">Open / Total</th>
                <th className="py-3 px-4 text-right">Station AQI</th>
                <th className="py-3 px-5 text-right">Water DO (mg/L)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {zoneMatrix.map((row) => (
                <tr key={row.zone} className="hover:bg-stone-50/80">
                  <td className="py-3.5 px-5 font-semibold text-stone-900">{row.zone}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-stone-950">
                    {row.riskScore}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium text-stone-700">
                    {row.riskBand}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-stone-700">{row.dominantHazard}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-stone-700">
                    {row.unresolvedComplaints} / {row.totalComplaints}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-stone-700">
                    {row.latestAqi ?? '—'}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs text-stone-700">
                    {row.latestDoMgL ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Experimental Statistical Trend Projection (Clearly Labelled) */}
      <div className="bg-stone-100/90 border border-stone-200 rounded-2xl p-6 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-stone-800">
          <Info className="w-4 h-4 text-emerald-800" />
          <span>Experimental Historical Trend Extrapolation (Non-Validated Estimate)</span>
        </div>
        {trends.experimentalForecast?.available ? (
          <div className="space-y-1 text-xs text-stone-700">
            <p>
              <strong>{trends.experimentalForecast.nextPeriodLabel}:</strong> Approximately{' '}
              <span className="font-mono font-bold text-stone-950">
                {trends.experimentalForecast.projectedComplaints}
              </span>{' '}
              complaints if linear historical reporting volume continues.
            </p>
            <p className="text-stone-500">{trends.experimentalForecast.methodologyNote}</p>
          </div>
        ) : (
          <p className="text-xs text-stone-600">{trends.experimentalForecast?.reason}</p>
        )}
      </div>
    </div>
  );
};

export const RiskAnalysisPage: React.FC<PageCommonProps> = ({ onNavigate }) => {
  const [stats, setStats] = useState<any>(null);
  const [readings, setReadings] = useState<EnvironmentalReading[]>([]);
  const [hotspots, setHotspots] = useState<HotspotCluster[]>([]);

  useEffect(() => {
    apiRequest('/api/dashboard/stats').then(setStats).catch(() => {});
    apiRequest<{ readings: EnvironmentalReading[] }>('/api/environment/readings')
      .then((res) => setReadings(res.readings || []))
      .catch(() => {});
    apiRequest<{ hotspots: HotspotCluster[] }>('/api/hotspots')
      .then((res) => setHotspots(res.hotspots || []))
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-10 space-y-10">
      <div className="border-b border-stone-200 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            Quantitative Methodology & Station Readings
          </div>
          <h1 className="text-3xl font-bold font-display text-stone-950 mt-1">
            Environmental Risk Analysis & Telemetry Stations
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('zone-scorecard')}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Zone Scorecards →
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-4 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ← Back to Charts Dashboard
          </button>
        </div>
      </div>

      {/* Documented Formula Breakdown */}
      <div className="bg-white border border-stone-200 rounded-2xl p-7 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold font-display text-stone-950">
          <FileSpreadsheet className="w-4 h-4 text-emerald-800" />
          <span>Documented 0–100 Environmental Risk Score Formula</span>
        </div>
        <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl font-mono text-xs text-stone-800">
          RiskScore(zone) = clamp(0, 100, SeveritySubscore[0..40] + HotspotSubscore[0..25] +
          SensorDeviationSubscore[0..35])
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-stone-600 leading-relaxed">
          <div className="p-4 border border-stone-200 rounded-xl space-y-1">
            <div className="font-semibold text-stone-900">1. Unresolved Complaint Weight (40%)</div>
            <p>
              Sums priority weights of open complaints in the zone (Low=1, Moderate=2.5, High=5,
              Critical=8) scaled against an 18-point saturation threshold.
            </p>
          </div>
          <div className="p-4 border border-stone-200 rounded-xl space-y-1">
            <div className="font-semibold text-stone-900">2. Spatial Hotspot Recurrence (25%)</div>
            <p>
              Adds 7 points per co-located complaint belonging to a verified ≤2.2 km spatial
              cluster within the watershed, capped at 25 points.
            </p>
          </div>
          <div className="p-4 border border-stone-200 rounded-xl space-y-1">
            <div className="font-semibold text-stone-900">3. Station Sensor Deviation (35%)</div>
            <p>
              Evaluates recorded ambient AQI (&gt;50), surface water Dissolved Oxygen (&lt;5.0
              mg/L), water pH outside [6.5, 8.5], rainfall (&gt;30 mm), and solid waste load.
            </p>
          </div>
        </div>
      </div>

      {/* Subscore Decomposition Table */}
      {stats?.zoneRiskMatrix && (
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-stone-200">
            <h2 className="text-base font-bold font-display text-stone-950">
              Subscore Decomposition by Watershed Zone
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-600">
                  <th className="py-3 px-5">Zone</th>
                  <th className="py-3 px-4 text-right">Complaint Subscore (/40)</th>
                  <th className="py-3 px-4 text-right">Hotspot Subscore (/25)</th>
                  <th className="py-3 px-4 text-right">Station Subscore (/35)</th>
                  <th className="py-3 px-5 text-right">Composite Score (/100)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 font-mono tabular-nums text-xs">
                {stats.zoneRiskMatrix.map((z: ZoneRiskSummary) => (
                  <tr key={z.zone}>
                    <td className="py-3 px-5 font-sans font-semibold text-stone-900">{z.zone}</td>
                    <td className="py-3 px-4 text-right">{z.complaintComponent}</td>
                    <td className="py-3 px-4 text-right">{z.hotspotComponent}</td>
                    <td className="py-3 px-4 text-right">{z.readingComponent}</td>
                    <td className="py-3 px-5 text-right font-bold text-emerald-900">
                      {z.riskScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Environmental Monitoring Station Readings */}
      <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold font-display text-stone-950">
              Recorded Environmental Station Readings ({readings.length})
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Each entry explicitly displays provenance (Sensor Reading, Field Officer Measurement,
              or Demonstration Baseline).
            </p>
          </div>
          {hotspots.length > 0 && (
            <span className="text-xs font-mono text-stone-600">
              Active Hotspots: {hotspots.length}
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 font-semibold text-stone-600">
                <th className="py-3 px-4">Station</th>
                <th className="py-3 px-4">Zone</th>
                <th className="py-3 px-3 text-right">AQI</th>
                <th className="py-3 px-3 text-right">PM2.5 (µg/m³)</th>
                <th className="py-3 px-3 text-right">Water pH</th>
                <th className="py-3 px-3 text-right">DO (mg/L)</th>
                <th className="py-3 px-3 text-right">Rainfall (mm)</th>
                <th className="py-3 px-4">Data Provenance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {readings.map((r) => (
                <tr key={r.readingId} className="hover:bg-stone-50">
                  <td className="py-3 px-4 font-semibold text-stone-900">
                    {r.stationName}{' '}
                    <span className="font-mono text-stone-400">({r.stationId})</span>
                  </td>
                  <td className="py-3 px-4 text-stone-700">{r.zone}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                    {r.aqi}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{r.pm25}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{r.waterPh}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {r.dissolvedOxygenMgL}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{r.rainfallMm}</td>
                  <td className="py-3 px-4 text-stone-600">{formatOriginLabel(r.dataOrigin)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const AlertsPage: React.FC<PageCommonProps> = ({ onNavigate }) => {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [filterSeverity, setFilterSeverity] = useState<string>('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ alerts: AlertItem[] }>('/api/admin/alerts')
      .then((res) => setAlerts(res.alerts || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const visible = alerts.filter(
    (a) => filterSeverity === 'All' || a.severity === filterSeverity
  );

  return (
    <div className="max-w-[1180px] mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            Public Hazard Advisories & Bulletins
          </div>
          <h1 className="text-3xl font-bold font-display text-stone-950 mt-1">
            Environmental Alerts & Precautions
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
          {['All', 'Emergency', 'Warning', 'Watch', 'Advisory'].map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setFilterSeverity(sev)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                filterSeverity === sev
                  ? 'bg-white text-stone-950 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-stone-500">Loading environmental bulletins...</div>
      ) : visible.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-sm text-stone-600">
          No environmental alerts match the selected severity filter.
        </div>
      ) : (
        <div className="space-y-5">
          {visible.map((alert) => (
            <div
              key={alert.alertId}
              className="bg-white border border-stone-200 rounded-2xl p-7 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  <strong className="text-amber-900">{alert.severity}</strong>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-stone-800">{alert.zone}</span>
                  <span aria-hidden="true">·</span>
                  <span>{alert.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{alert.active ? 'Active Bulletin' : 'Archived'}</span>
                </div>
                <span className="font-mono">
                  {alert.alertId} · {new Date(alert.createdAt).toLocaleDateString()}
                </span>
              </div>

              <h2 className="text-xl font-bold font-display text-stone-950">{alert.title}</h2>
              <p className="text-sm text-stone-700 leading-relaxed">{alert.message}</p>

              {alert.recommendedPrecautions && alert.recommendedPrecautions.length > 0 && (
                <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-1.5">
                  <div className="text-xs font-semibold text-stone-900">
                    Recommended Public Precautions
                  </div>
                  <ul className="space-y-1 text-xs text-stone-700">
                    {alert.recommendedPrecautions.map((p, idx) => (
                      <li key={idx}>· {p}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-2 flex items-center justify-between text-xs text-stone-500">
                <span>
                  Issued by {alert.createdByName} · {formatOriginLabel(alert.dataOrigin)}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('map')}
                  className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                >
                  Inspect Zone on Map →
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
