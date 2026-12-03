import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Search,
  Layers,
  Flame,
  ShieldAlert,
  ExternalLink,
  MapPin,
  Loader2,
} from 'lucide-react';
import { apiRequest, formatOriginLabel } from '../api';
import type { PageCommonProps } from '../api';
import { DEPARTMENTS, HAZARD_CATEGORIES, MONITORED_ZONES } from '../types';
import type {
  ComplaintRecord,
  ComplaintStatus,
  HotspotCluster,
  MapsGroundingResult,
  PriorityLevel,
} from '../types';
import { VoiceRecorderButton } from '../components/VoiceRecorderButton';

const CATEGORY_STYLES: Record<
  string,
  { color: string; bg: string; shortCode: string }
> = {
  'Air Pollution': { color: '#475569', bg: '#f1f5f9', shortCode: 'AIR' },
  'Water Pollution': { color: '#0284c7', bg: '#e0f2fe', shortCode: 'WTR' },
  'Waste Pollution': { color: '#d97706', bg: '#fef3c7', shortCode: 'WST' },
  'Vegetation Loss': { color: '#15803d', bg: '#dcfce7', shortCode: 'VEG' },
  'Flooding & Waterlogging': { color: '#1d4ed8', bg: '#dbeafe', shortCode: 'FLD' },
};

function createCategoryIcon(category: string, priority: string): L.DivIcon {
  const style = CATEGORY_STYLES[category] || {
    color: '#065f46',
    bg: '#d1fae5',
    shortCode: 'ENV',
  };
  const ringColor =
    priority === 'Critical'
      ? '#dc2626'
      : priority === 'High'
        ? '#ea580c'
        : style.color;

  const html = `
    <div style="
      width: 34px;
      height: 34px;
      border-radius: 50% 50% 50% 4px;
      transform: rotate(-45deg);
      background: ${style.color};
      border: 2.5px solid ${ringColor === style.color ? '#ffffff' : ringColor};
      box-shadow: 0 4px 10px rgba(0,0,0,0.22);
      display: flex;
      align-items: center;
      justify-content: center;
    ">
      <span style="
        transform: rotate(45deg);
        color: #ffffff;
        font-family: 'JetBrains Mono', monospace;
        font-size: 9px;
        font-weight: 700;
        letter-spacing: -0.02em;
      ">${style.shortCode}</span>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'ecoguardian-custom-pin',
    iconSize: [34, 34],
    iconAnchor: [17, 32],
    popupAnchor: [0, -28],
  });
}

export const HazardMapPage: React.FC<PageCommonProps> = ({ user, onNavigate }) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [hazards, setHazards] = useState<ComplaintRecord[]>([]);
  const [hotspots, setHotspots] = useState<HotspotCluster[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedZone, setSelectedZone] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [showHotspots, setShowHotspots] = useState<boolean>(true);
  const [selectedComplaint, setSelectedComplaint] = useState<ComplaintRecord | null>(null);

  // Admin inline update state
  const [adminStatus, setAdminStatus] = useState<ComplaintStatus>('Verified');
  const [adminPriority, setAdminPriority] = useState<PriorityLevel>('High');
  const [adminDept, setAdminDept] = useState<string>(DEPARTMENTS[0]);
  const [adminNote, setAdminNote] = useState<string>('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');

  // Google Maps Grounding Explorer state
  const [mapsQuery, setMapsQuery] = useState(
    'Nearest municipal solid waste centers, recycling facilities, and pollution control offices'
  );
  const [mapsLoading, setMapsLoading] = useState(false);
  const [mapsError, setMapsError] = useState('');
  const [mapsResult, setMapsResult] = useState<MapsGroundingResult | null>(null);

  const fetchMapData = async () => {
    try {
      const params = new URLSearchParams();
      if (selectedCategory !== 'All') params.set('category', selectedCategory);
      if (selectedZone !== 'All') params.set('zone', selectedZone);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());

      const res = await apiRequest<{
        hazards: ComplaintRecord[];
        hotspots: HotspotCluster[];
      }>(`/api/map/hazards?${params.toString()}`);

      setHazards(res.hazards || []);
      setHotspots(res.hotspots || []);
      if (selectedComplaint) {
        const refreshed = (res.hazards || []).find(
          (h) => h.complaintId === selectedComplaint.complaintId
        );
        if (refreshed) setSelectedComplaint(refreshed);
      }
    } catch {
      // Handled gracefully
    }
  };

  useEffect(() => {
    fetchMapData();
  }, [selectedCategory, selectedZone, searchQuery]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [12.9716, 77.5946],
      zoom: 11,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors · EcoGuardian Geospatial Engine',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Render real database markers, spatial density heatmap layer, and hotspot boundaries
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // 1. Complaint Density Heatmap Layer (radial intensity gradients computed from actual coordinates)
    if (showHeatmap) {
      for (const h of hazards) {
        const weight =
          h.priority === 'Critical'
            ? 1.0
            : h.priority === 'High'
              ? 0.75
              : h.priority === 'Moderate'
                ? 0.5
                : 0.35;

        L.circle([h.coordinates.lat, h.coordinates.lng], {
          radius: 950 * weight + 450,
          stroke: false,
          fillColor: weight >= 0.75 ? '#ef4444' : '#f59e0b',
          fillOpacity: 0.16 * weight + 0.08,
          interactive: false,
        }).addTo(group);

        L.circle([h.coordinates.lat, h.coordinates.lng], {
          radius: 420 * weight + 180,
          stroke: false,
          fillColor: '#dc2626',
          fillOpacity: 0.22 * weight + 0.06,
          interactive: false,
        }).addTo(group);
      }
    }

    // 2. Recurring Hotspot Cluster Polygons/Circles (actual >= 2 co-located incidents within 2.2 km)
    if (showHotspots) {
      for (const hs of hotspots) {
        const hsColor =
          hs.severityLevel === 'Critical'
            ? '#b91c1c'
            : hs.severityLevel === 'High'
              ? '#d97706'
              : '#047857';

        const circle = L.circle([hs.center.lat, hs.center.lng], {
          radius: hs.radiusMeters,
          color: hsColor,
          weight: 2,
          dashArray: '6 4',
          fillColor: hsColor,
          fillOpacity: 0.09,
        });

        circle.bindTooltip(
          `<strong>Recurring Hotspot (${hs.zone})</strong><br/>${hs.complaintCount} incidents · Dominant: ${hs.dominantCategory}`,
          { sticky: true }
        );
        circle.addTo(group);
      }
    }

    // 3. Individual Hazard Markers with distinct category styles
    const boundsPoints: L.LatLngExpression[] = [];
    for (const c of hazards) {
      const latlng: [number, number] = [c.coordinates.lat, c.coordinates.lng];
      boundsPoints.push(latlng);

      const marker = L.marker(latlng, {
        icon: createCategoryIcon(c.category, c.priority),
      });

      marker.on('click', () => {
        setSelectedComplaint(c);
        setAdminStatus(c.status);
        setAdminPriority(c.priority);
        setAdminDept(
          c.assignedDepartment && c.assignedDepartment !== 'Unassigned'
            ? c.assignedDepartment
            : DEPARTMENTS[0]
        );
        setUpdateMsg('');
      });

      marker.bindPopup(`
        <div style="min-width: 210px;">
          <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #065f46; font-weight: 600;">
            ${c.complaintId} · ${c.category}
          </div>
          <div style="font-weight: 700; font-size: 13px; color: #1c1917; margin-top: 4px;">
            ${c.title}
          </div>
          <div style="font-size: 11px; color: #57534e; margin-top: 4px;">
            ${c.locationName} (${c.zone})
          </div>
          <div style="font-size: 11px; color: #292524; margin-top: 6px;">
            Status: <strong>${c.status}</strong> · Priority: <strong>${c.priority}</strong>
          </div>
        </div>
      `);

      marker.addTo(group);
    }

    if (boundsPoints.length > 0) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds.pad(0.22), { maxZoom: 13 });
    }
  }, [hazards, hotspots, showHeatmap, showHotspots]);

  const handleAdminStatusSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComplaint) return;
    setUpdatingStatus(true);
    setUpdateMsg('');
    try {
      await apiRequest(`/api/complaints/${selectedComplaint.complaintId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: adminStatus,
          priority: adminPriority,
          assignedDepartment: adminDept,
          note: adminNote || `Updated via Geospatial Command Map.`,
        }),
      });
      setAdminNote('');
      setUpdateMsg('Complaint status updated in database.');
      await fetchMapData();
    } catch (err: any) {
      setUpdateMsg(err.message || 'Could not update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const runMapsGroundingSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery !== undefined ? overrideQuery : mapsQuery).trim();
    if (!q) return;
    if (overrideQuery !== undefined) {
      setMapsQuery(overrideQuery);
    }

    setMapsError('');
    setMapsLoading(true);
    try {
      const anchorLat = selectedComplaint?.coordinates.lat ?? 12.9716;
      const anchorLng = selectedComplaint?.coordinates.lng ?? 77.5946;
      const contextLabel = selectedComplaint
        ? ` near ${selectedComplaint.locationName} (${selectedComplaint.zone}, Bengaluru)`
        : selectedZone !== 'All'
          ? ` in ${selectedZone}, Bengaluru`
          : ' in Bengaluru';

      const res = await apiRequest<MapsGroundingResult>('/api/ai/maps-grounding', {
        method: 'POST',
        body: JSON.stringify({
          query: `${q}${contextLabel}`,
          latitude: anchorLat,
          longitude: anchorLng,
        }),
      });
      setMapsResult(res);
    } catch (err: any) {
      setMapsError(err.message || 'Google Maps grounding lookup failed.');
    } finally {
      setMapsLoading(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            Geospatial Surveillance & Spatial Hotspot Engine
          </div>
          <h1 className="text-3xl font-bold font-display text-stone-950 mt-1">
            Interactive Environmental Hazard Map
          </h1>
          <p className="text-xs text-stone-600 mt-1">
            Displaying {hazards.length} database-verified complaint coordinates and{' '}
            {hotspots.length} recurring spatial hotspots (≤2.2 km cluster radius).
          </p>
        </div>

        {/* Layer Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showHeatmap
                ? 'bg-amber-50 text-amber-950 border-amber-300'
                : 'bg-white text-stone-600 border-stone-200'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Density Heatmap: {showHeatmap ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHotspots((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showHotspots
                ? 'bg-red-50 text-red-900 border-red-200'
                : 'bg-white text-stone-600 border-stone-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Hotspot Zones: {showHotspots ? 'On' : 'Off'}</span>
          </button>
        </div>
      </div>

      {/* Search, Category & Zone Filters */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search complaint ID, title, street landmark, or watershed..."
            className="w-full pl-9 pr-4 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
        >
          <option value="All">All Hazard Categories</option>
          {HAZARD_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={selectedZone}
          onChange={(e) => setSelectedZone(e.target.value)}
          className="px-3.5 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
        >
          <option value="All">All Monitored Zones</option>
          {MONITORED_ZONES.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
      </div>

      {/* Main Map + Side Inspector Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <div ref={mapContainerRef} className="w-full h-[540px]" />

          {/* Category Marker Legend */}
          <div className="px-5 py-3.5 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-600">
            <span className="font-semibold text-stone-800">Marker Key:</span>
            {Object.entries(CATEGORY_STYLES).map(([cat, st]) => (
              <span key={cat} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold text-white rounded"
                  style={{ backgroundColor: st.color }}
                >
                  {st.shortCode}
                </span>
                <span>{cat}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Selected Marker Inspector + Recurring Hotspots Panel */}
        <div className="lg:col-span-4 space-y-5">
          {selectedComplaint ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span className="font-mono font-bold text-emerald-900">
                  {selectedComplaint.complaintId}
                </span>
                <span>{formatOriginLabel(selectedComplaint.dataOrigin)}</span>
              </div>

              <h2 className="text-lg font-bold font-display text-stone-950">
                {selectedComplaint.title}
              </h2>
              <p className="text-xs text-stone-600 leading-relaxed">
                {selectedComplaint.description}
              </p>

              <div className="pt-2 border-t border-stone-100 space-y-1.5 text-xs text-stone-700">
                <div>
                  <strong>Category:</strong> {selectedComplaint.category}
                </div>
                <div>
                  <strong>Location:</strong> {selectedComplaint.locationName} ({selectedComplaint.zone})
                </div>
                <div className="font-mono">
                  <strong>Coordinates:</strong> {selectedComplaint.coordinates.lat},{' '}
                  {selectedComplaint.coordinates.lng}
                </div>
                <div>
                  <strong>Current Status:</strong> {selectedComplaint.status} ·{' '}
                  <strong>Priority:</strong> {selectedComplaint.priority}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('track', selectedComplaint.complaintId)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
              >
                <span>Open Full Timeline & Acknowledgement PDF</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>

              {/* Authorized Administrator Direct Map Update */}
              {user?.role === 'admin' && (
                <form
                  onSubmit={handleAdminStatusSave}
                  className="pt-4 border-t border-stone-200 space-y-3"
                >
                  <div className="text-xs font-bold text-stone-900">
                    Administrator Direct Status Update
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={adminStatus}
                      onChange={(e) => setAdminStatus(e.target.value as ComplaintStatus)}
                      className="px-2.5 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="Report Submitted">Report Submitted</option>
                      <option value="Under Review">Under Review</option>
                      <option value="Verified">Verified</option>
                      <option value="Assigned to Department">Assigned to Department</option>
                      <option value="Action in Progress">Action in Progress</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                    <select
                      value={adminPriority}
                      onChange={(e) => setAdminPriority(e.target.value as PriorityLevel)}
                      className="px-2.5 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="Low">Low</option>
                      <option value="Moderate">Moderate</option>
                      <option value="High">High</option>
                      <option value="Critical">Critical</option>
                    </select>
                  </div>
                  <select
                    value={adminDept}
                    onChange={(e) => setAdminDept(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    placeholder="Audit trail note..."
                    className="w-full px-2.5 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={updatingStatus}
                    className="w-full px-3 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
                  >
                    {updatingStatus ? 'Updating...' : 'Save Status Update'}
                  </button>
                  {updateMsg && <p className="text-xs text-emerald-800">{updateMsg}</p>}
                </form>
              )}
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 text-xs text-stone-600 space-y-2">
              <div className="text-sm font-bold font-display text-stone-950">
                Select any map marker to inspect
              </div>
              <p className="leading-relaxed">
                Click a category pin on the map to view full citizen observations, coordinates,
                priority level, and resolution timeline.
              </p>
            </div>
          )}

          {/* Spatial Hotspot Analysis Summary */}
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-700" />
              <h3 className="text-sm font-bold font-display text-stone-950">
                Identified Environmental Hotspots
              </h3>
            </div>

            {hotspots.length === 0 ? (
              <p className="text-xs text-stone-500">
                No multi-complaint spatial clusters detected under current filter criteria.
              </p>
            ) : (
              <div className="space-y-3">
                {hotspots.map((hs) => (
                  <button
                    key={hs.hotspotId}
                    type="button"
                    onClick={() => {
                      mapInstanceRef.current?.flyTo([hs.center.lat, hs.center.lng], 14, {
                        duration: 0.6,
                      });
                    }}
                    className="w-full text-left p-3.5 bg-stone-50 hover:bg-stone-100 border border-stone-200 rounded-xl transition-colors space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-stone-900">{hs.zone}</span>
                      <span className="font-mono font-semibold text-red-700">
                        {hs.complaintCount} reports
                      </span>
                    </div>
                    <div className="text-xs text-stone-600">
                      Dominant: {hs.dominantCategory} · {hs.unresolvedCount} unresolved ·{' '}
                      {hs.severityLevel} Risk
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Google Maps Grounding: Nearby Environmental & Civic Infrastructure Explorer */}
      <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-4 border-b border-stone-200">
          <div>
            <div className="text-xs font-mono text-emerald-800">
              Live Google Maps Grounding · Gemini 3.8 Flash
            </div>
            <h2 className="text-xl font-bold font-display text-stone-950 mt-0.5">
              Nearby Civic & Environmental Infrastructure Lookup
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              {selectedComplaint
                ? `Anchored to selected marker ${selectedComplaint.complaintId} (${selectedComplaint.coordinates.lat}, ${selectedComplaint.coordinates.lng} · ${selectedComplaint.zone})`
                : 'Anchored to Bengaluru monitored watershed network (select any map pin above to anchor to its exact GPS coordinates).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                runMapsGroundingSearch(
                  'Nearest municipal solid waste management & dry waste collection centers'
                )
              }
              className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 border border-stone-200 rounded-lg hover:bg-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Waste & Recycling Centers
            </button>
            <button
              type="button"
              onClick={() =>
                runMapsGroundingSearch(
                  'Water supply, sewage treatment plants, and lake conservation offices'
                )
              }
              className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 border border-stone-200 rounded-lg hover:bg-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Watershed & STP Facilities
            </button>
            <button
              type="button"
              onClick={() =>
                runMapsGroundingSearch(
                  'Public hospitals, emergency clinics, and civic ward offices'
                )
              }
              className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 border border-stone-200 rounded-lg hover:bg-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Hospitals & Ward Offices
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runMapsGroundingSearch();
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <input
            type="text"
            value={mapsQuery}
            onChange={(e) => setMapsQuery(e.target.value)}
            placeholder="Ask Google Maps about nearby environmental agencies, lakes, drains, recycling centers..."
            className="flex-1 px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
          />
          <div className="flex items-center gap-2">
            <VoiceRecorderButton
              compact
              onTranscribed={(transcript) => {
                setMapsError('');
                setMapsQuery(transcript);
              }}
              onError={(msg) => setMapsError(msg)}
            />
            <button
              type="submit"
              disabled={mapsLoading}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {mapsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <MapPin className="w-3.5 h-3.5" />
              )}
              <span>{mapsLoading ? 'Searching Google Maps...' : 'Query Google Maps'}</span>
            </button>
          </div>
        </form>

        {mapsError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
            {mapsError}
          </div>
        )}

        {mapsResult && (
          <div className="p-5 bg-stone-50 border border-stone-200 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
              <span className="font-semibold text-emerald-900">
                Grounded Geographical Summary
              </span>
              {mapsResult.coordinatesUsed && (
                <span className="font-mono">
                  Coords: {mapsResult.coordinatesUsed.latitude},{' '}
                  {mapsResult.coordinatesUsed.longitude} · {mapsResult.modelUsed}
                </span>
              )}
            </div>

            <p className="text-sm text-stone-800 leading-relaxed whitespace-pre-wrap">
              {mapsResult.answer}
            </p>

            {mapsResult.places.length > 0 && (
              <div className="pt-3 border-t border-stone-200 space-y-2.5">
                <div className="text-xs font-mono font-semibold text-stone-900">
                  Google Maps Source Links ({mapsResult.places.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {mapsResult.places.map((place, idx) => (
                    <div
                      key={`${place.uri}-${idx}`}
                      className="p-3.5 bg-white border border-stone-200 rounded-xl space-y-1.5"
                    >
                      <a
                        href={place.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 hover:text-emerald-700 underline"
                      >
                        <span>{place.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      {place.reviewSnippets.length > 0 && (
                        <div className="space-y-1">
                          {place.reviewSnippets.map((snip, sIdx) => (
                            <p key={sIdx} className="text-[11px] text-stone-600 leading-snug">
                              &ldquo;{snip}&rdquo;
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
