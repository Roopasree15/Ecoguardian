import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  AlertTriangle,
  Camera,
  MapPin,
  BarChart3,
  FileCheck2,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, formatOriginLabel } from '../api';
import type { PageCommonProps } from '../api';
import type { AlertItem } from '../types';
import { SafeImage } from '../components/Layout';

export const HomePage: React.FC<PageCommonProps> = ({ onNavigate }) => {
  const [stats, setStats] = useState<{
    total: number;
    resolved: number;
    pending: number;
    highPriority: number;
    overallRiskScore: number;
    hotspotCount: number;
  } | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);

  useEffect(() => {
    apiRequest('/api/dashboard/stats')
      .then((res) => {
        setStats({
          total: res.totals.total,
          resolved: res.totals.resolved,
          pending: res.totals.pending,
          highPriority: res.totals.highPriority,
          overallRiskScore: res.overallRiskScore,
          hotspotCount: Array.isArray(res.hotspots) ? res.hotspots.length : 0,
        });
      })
      .catch(() => {});

    apiRequest<{ alerts: AlertItem[] }>('/api/admin/alerts')
      .then((res) => {
        setAlerts((res.alerts || []).filter((a) => a.active).slice(0, 2));
      })
      .catch(() => {});
  }, []);

  return (
    <div>
      {/* Editorial 2-Column Hero Split */}
      <section className="max-w-[1360px] mx-auto px-6 pt-10 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-stone-200 rounded-2xl p-8 md:p-10">
            <div className="space-y-5">
              <div className="text-xs font-medium text-emerald-800 tracking-wide">
                Environmental Monitoring & Hazard Management · Detect Today, Protect Tomorrow
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold font-display text-stone-950 leading-[1.12] tracking-tight">
                Unified environmental surveillance from citizen observation to field action.
              </h1>
              <p className="text-base text-stone-600 leading-relaxed max-w-[62ch]">
                EcoGuardian connects citizen hazard photographs, multimodal AI triage,
                geospatial hotspot clustering, and municipal department workflows in a single
                accountable registry.
              </p>
            </div>

            <div className="pt-8 space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('report')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Report Environmental Issue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('map')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-stone-800 bg-stone-100 rounded-lg hover:bg-stone-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Explore Hazard Map</span>
                </button>
              </div>

              <div className="pt-5 border-t border-stone-200 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
                <span>5 Monitored Watershed Corridors</span>
                <span aria-hidden="true">·</span>
                <span>Gemini Multimodal Triage + Rule Fallback</span>
                <span aria-hidden="true">·</span>
                <span>6-Stage Accountable Resolution Audit</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-stone-200 min-h-[340px]">
            <SafeImage
              src="/src/assets/images/hero_ecosystem_monitoring_1793544446749.jpg"
              alt="Aerial view of temperate emerald river basin and coastal watershed"
              className="w-full h-full lg:h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex flex-col justify-end p-8">
              <p className="text-xs font-medium text-emerald-200 mb-1">
                Watershed & Atmospheric Surveillance Network
              </p>
              <p className="text-lg font-display font-semibold text-white max-w-md">
                Real-time spatial visibility across air quality, surface waterbodies, urban waste,
                forest canopy, and stormwater floodplains.
              </p>
            </div>
          </div>
        </div>

        {/* Full-Width Live Registry KPI Strip Below Hero Split */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <div className="text-xs text-stone-500">Registered Reports</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-stone-950">
              {stats ? stats.total : '—'}
            </div>
            <div className="mt-1 text-xs text-stone-500">Database records</div>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <div className="text-xs text-stone-500">Open Action Queue</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
              {stats ? stats.pending : '—'}
            </div>
            <div className="mt-1 text-xs text-stone-500">Awaiting closure</div>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <div className="text-xs text-stone-500">Resolved Hazards</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {stats ? stats.resolved : '—'}
            </div>
            <div className="mt-1 text-xs text-stone-500">Verified mitigated</div>
          </div>
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <div className="text-xs text-stone-500">Active Spatial Hotspots</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-700">
              {stats ? stats.hotspotCount : '—'}
            </div>
            <div className="mt-1 text-xs text-stone-500">Clustered zones (≤2.2 km)</div>
          </div>
          <div className="col-span-2 lg:col-span-1 bg-white border border-stone-200 rounded-xl p-5">
            <div className="text-xs text-stone-500">Composite Risk Index</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-950">
              {stats ? `${stats.overallRiskScore}/100` : '—'}
            </div>
            <div className="mt-1 text-xs text-stone-500">Multi-zone mean score</div>
          </div>
        </div>
      </section>

      {/* Active Public Alerts Section (if any active in DB) */}
      {alerts.length > 0 && (
        <section className="max-w-[1360px] mx-auto px-6 py-4">
          <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-amber-200/70">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                <h2 className="text-base font-semibold text-stone-900">
                  Active Environmental Advisories
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                View All Public Alerts →
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
              {alerts.map((a) => (
                <div key={a.alertId} className="space-y-1.5">
                  <div className="text-xs text-amber-900 font-medium">
                    {a.severity} · {a.zone} · {a.category}
                  </div>
                  <div className="text-sm font-semibold text-stone-900">{a.title}</div>
                  <p className="text-xs text-stone-700 leading-relaxed">{a.message}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Asymmetric Bento Capabilities Section */}
      <section className="max-w-[1360px] mx-auto px-6 py-12">
        <div className="max-w-2xl mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold font-display text-stone-950">
            Five core environmental intelligence modules
          </h2>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">
            Every workflow operates directly on database records with explicit separation
            between citizen observations, station measurements, and preliminary AI triage.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-white border border-stone-200 rounded-2xl p-8 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="text-xs font-mono text-emerald-800">01. Citizen Hazard Triage</div>
              <h3 className="text-xl font-bold font-display text-stone-950">
                Three-step AI-assisted environmental complaint reporting
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed max-w-xl">
                Capture field photographs, GPS coordinates, and hazard descriptions with real-time
                keyword detection. Step 2 performs preliminary Gemini multimodal analysis (with
                deterministic rule-based fallback) before registering a trackable complaint ID.
              </p>
            </div>
            <div className="pt-6 mt-6 border-t border-stone-100 flex items-center justify-between">
              <span className="text-xs text-stone-500">
                Supports Air · Water · Waste · Vegetation · Flooding
              </span>
              <button
                type="button"
                onClick={() => onNavigate('report')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Open Reporting Workflow</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-8 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="text-xs font-mono text-emerald-800">02. Multimodal Vision Lab</div>
              <h3 className="text-xl font-bold font-display text-stone-950">
                Standalone AI environmental image analysis
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Upload field imagery for four-tab assessment covering classification, observable
                indicators, risk summary, and recommended verification steps.
              </p>
            </div>
            <div className="pt-6 mt-6 border-t border-stone-100">
              <button
                type="button"
                onClick={() => onNavigate('ai-detection')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4" />
                <span>Launch AI Detection Lab</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-8 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="text-xs font-mono text-emerald-800">03. Geospatial Surveillance</div>
              <h3 className="text-xl font-bold font-display text-stone-950">
                Leaflet hazard map, density layer & hotspot clustering
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Visualize real complaint coordinates on OpenStreetMap with category markers,
                spatial recurrence hotspots, and direct administrative status controls.
              </p>
            </div>
            <div className="pt-6 mt-6 border-t border-stone-100">
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer whitespace-nowrap shrink-0"
              >
                <MapPin className="w-4 h-4" />
                <span>Open Interactive Map</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-8 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="text-xs font-mono text-emerald-800">04. Quantitative Analytics</div>
              <h3 className="text-xl font-bold font-display text-stone-950">
                Environmental intelligence & 0–100 risk matrix
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Six interactive Chart.js visualizations, zone-level filtering, documented composite
                risk formula, and plain-language database briefings.
              </p>
            </div>
            <div className="pt-6 mt-6 border-t border-stone-100">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer whitespace-nowrap shrink-0"
              >
                <BarChart3 className="w-4 h-4" />
                <span>View Analytics Dashboard</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-8 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="text-xs font-mono text-emerald-800">05. Public Accountability</div>
              <h3 className="text-xl font-bold font-display text-stone-950">
                Six-stage resolution timeline & PDF acknowledgement
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Search any Complaint ID to inspect timestamped status updates, view nearby zone
                reports safely, request updates, and download official PDF receipts.
              </p>
            </div>
            <div className="pt-6 mt-6 border-t border-stone-100">
              <button
                type="button"
                onClick={() => onNavigate('track')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileCheck2 className="w-4 h-4" />
                <span>Track Complaint ID</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Field Domains Media Rest Section */}
      <section className="max-w-[1360px] mx-auto px-6 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
            <div className="h-64 overflow-hidden">
              <SafeImage
                src="/src/assets/images/field_water_sampling_1793544447501.jpg"
                alt="Freshwater stream hydrological monitoring corridor"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-2">
              <div className="text-xs text-stone-500">
                Hydrology & Watershed Protection · Surface Water Triage
              </div>
              <h3 className="text-lg font-bold font-display text-stone-950">
                Bridging visual foaming & discoloration reports with station water telemetry
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Citizen reports of untreated discharge or aquatic distress are cross-referenced
                with Dissolved Oxygen (mg/L), pH, and turbidity station logs for rapid watershed
                sampling dispatch.
              </p>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
            <div className="h-64 overflow-hidden">
              <SafeImage
                src="/src/assets/images/urban_air_canopy_1793544447455.jpg"
                alt="Urban ecological park canopy and clean air corridor"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-2">
              <div className="text-xs text-stone-500">
                Urban Forestry & Ambient Air · Canopy Preservation
              </div>
              <h3 className="text-lg font-bold font-display text-stone-950">
                Protecting urban tree buffers and monitoring particulate plumes
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Unauthorized tree-felling reports and industrial smoke plumes trigger targeted
                tasks across the Forestry & Urban Canopy Department and Air Quality Control Board.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export const AboutPage: React.FC<PageCommonProps> = ({ onNavigate }) => {
  return (
    <div className="max-w-[1120px] mx-auto px-6 py-12 space-y-12">
      <div className="space-y-4 max-w-3xl">
        <div className="text-xs font-medium text-emerald-800">
          About EcoGuardian · Scientific & Architectural Overview
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold font-display text-stone-950">
          Combining participatory environmental science with responsible AI decision support.
        </h1>
        <p className="text-base text-stone-600 leading-relaxed">
          EcoGuardian was designed to close the operational gap between neighborhood-level
          environmental observations and formal municipal enforcement—while upholding strict
          scientific honesty regarding what visual AI can and cannot establish.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-stone-200 rounded-2xl p-7 space-y-3">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
            <ShieldCheck className="w-4 h-4" />
            <span>Scientific Boundaries of AI Triage</span>
          </div>
          <p className="text-sm text-stone-600 leading-relaxed">
            Optical photographs and citizen text descriptions allow multimodal models to suggest
            probable hazard categories (such as visible smoke plumes, solid waste accumulation, or
            surface foaming). However, an image alone <strong>cannot</strong> establish chemical
            contamination, water potability, heavy-metal toxicity, or exact pollutant
            concentrations. Every AI classification in EcoGuardian is labeled as a preliminary
            suggestion awaiting human verification.
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-7 space-y-3">
          <div className="text-emerald-800 font-semibold text-sm">
            Data Provenance & Transparency Labels
          </div>
          <p className="text-sm text-stone-600 leading-relaxed">
            Every record stored in EcoGuardian carries an explicit provenance attribute so
            administrators and citizens can distinguish data origins at a glance:
          </p>
          <ul className="space-y-1.5 text-xs text-stone-700 pt-1">
            <li>
              <strong>{formatOriginLabel('citizen_reported')}:</strong> Submitted directly through
              the 3-step Citizen Reporting workflow.
            </li>
            <li>
              <strong>{formatOriginLabel('sensor_reading')}:</strong> Logged from continuous or
              grab-sample monitoring stations.
            </li>
            <li>
              <strong>{formatOriginLabel('demonstration')}:</strong> Seeded baseline records for
              testing multi-zone charts and hotspot clustering.
            </li>
          </ul>
        </div>
      </div>

      <div className="bg-white border border-stone-200 rounded-2xl p-8 space-y-6">
        <h2 className="text-xl font-bold font-display text-stone-950">
          End-to-End Platform Architecture
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
          <div className="space-y-2">
            <div className="font-mono text-xs text-emerald-800">01. Ingestion & Storage</div>
            <div className="font-semibold text-stone-900">11 Mongoose Collections</div>
            <p className="text-stone-600 text-xs leading-relaxed">
              Structured schemas for Users, Complaints, ComplaintImages, AIDetections,
              HazardAssessments, Alerts, Tasks, CitizenQueries, EnvironmentalReadings,
              ComplaintStatusHistory, and EnvironmentalActions.
            </p>
          </div>
          <div className="space-y-2">
            <div className="font-mono text-xs text-emerald-800">02. Spatial & Risk Math</div>
            <div className="font-semibold text-stone-900">Haversine Clustering & Risk Index</div>
            <p className="text-stone-600 text-xs leading-relaxed">
              Recurring hotspots are computed deterministically from real complaint coordinates
              within a 2.2 km radius, feeding a documented 0–100 composite risk score.
            </p>
          </div>
          <div className="space-y-2">
            <div className="font-mono text-xs text-emerald-800">03. Role-Based Governance</div>
            <div className="font-semibold text-stone-900">JWT & Bcrypt Access Control</div>
            <p className="text-stone-600 text-xs leading-relaxed">
              Citizens submit issues, track timelines, and download PDF acknowledgements without
              exposing private user data; Administrators verify reports, dispatch tasks, and issue
              alerts.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-stone-100 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="px-4 py-2 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
          >
            Submit a Field Report
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-4 py-2 text-sm font-medium text-stone-800 bg-stone-100 rounded-lg hover:bg-stone-200 cursor-pointer"
          >
            Inspect Live Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
