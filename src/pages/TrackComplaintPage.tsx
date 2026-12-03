import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Search,
  Download,
  BellRing,
  CheckCircle2,
  Clock,
  MapPin,
} from 'lucide-react';
import { apiRequest, formatOriginLabel } from '../api';
import type { PageCommonProps } from '../api';
import { DEPARTMENTS } from '../types';
import type {
  ComplaintRecord,
  ComplaintStatus,
  PriorityLevel,
  TimelineEvent,
} from '../types';
import { SafeImage } from '../components/Layout';

const TIMELINE_STAGES: ComplaintStatus[] = [
  'Report Submitted',
  'Under Review',
  'Verified',
  'Assigned to Department',
  'Action in Progress',
  'Resolved',
];

interface TrackComplaintPageProps extends PageCommonProps {
  initialComplaintId?: string;
}

export const TrackComplaintPage: React.FC<TrackComplaintPageProps> = ({
  user,
  initialComplaintId,
}) => {
  const [queryId, setQueryId] = useState(initialComplaintId || 'EG-2026-1001');
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [complaint, setComplaint] = useState<ComplaintRecord | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [similarComplaints, setSimilarComplaints] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [requestFeedback, setRequestFeedback] = useState('');

  // Admin inline update controls
  const [adminStatus, setAdminStatus] = useState<ComplaintStatus>('Verified');
  const [adminPriority, setAdminPriority] = useState<PriorityLevel>('High');
  const [adminDept, setAdminDept] = useState<string>(DEPARTMENTS[0]);
  const [adminNote, setAdminNote] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);

  const loadComplaintById = async (idToFetch: string) => {
    const trimmed = idToFetch.trim().toUpperCase();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    setRequestFeedback('');
    try {
      const res = await apiRequest<{
        complaint: ComplaintRecord;
        timeline: TimelineEvent[];
        similarComplaints: any[];
      }>(`/api/complaints/${encodeURIComponent(trimmed)}`);

      setComplaint(res.complaint);
      setTimeline(res.timeline || []);
      setSimilarComplaints(res.similarComplaints || []);
      setAdminStatus(res.complaint.status);
      setAdminPriority(res.complaint.priority);
      setAdminDept(
        res.complaint.assignedDepartment && res.complaint.assignedDepartment !== 'Unassigned'
          ? res.complaint.assignedDepartment
          : DEPARTMENTS[0]
      );
    } catch (err: any) {
      setComplaint(null);
      setError(err.message || 'Complaint ID not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiRequest<{ complaints: ComplaintRecord[] }>('/api/complaints')
      .then((res) => {
        const ids = (res.complaints || []).slice(0, 6).map((c) => c.complaintId);
        setRecentIds(ids);
        const target = initialComplaintId || ids[0] || 'EG-2026-1001';
        setQueryId(target);
        loadComplaintById(target);
      })
      .catch(() => {
        if (initialComplaintId) loadComplaintById(initialComplaintId);
      });
  }, [initialComplaintId]);

  const handleRequestStatusUpdate = async () => {
    if (!complaint) return;
    setRequestFeedback('');
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/complaints/${complaint.complaintId}/request-update`,
        {
          method: 'POST',
          body: JSON.stringify({
            note: `Citizen requested progress review via Complaint Tracking page.`,
          }),
        }
      );
      setRequestFeedback(res.message);
      loadComplaintById(complaint.complaintId);
    } catch (err: any) {
      setRequestFeedback(err.message || 'Unable to submit update request.');
    }
  };

  const handleAdminTimelineUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaint) return;
    setSavingAdmin(true);
    setRequestFeedback('');
    try {
      await apiRequest(`/api/complaints/${complaint.complaintId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: adminStatus,
          priority: adminPriority,
          assignedDepartment: adminDept,
          note: adminNote,
        }),
      });
      setAdminNote('');
      setRequestFeedback('Status update persisted to MongoDB audit timeline.');
      await loadComplaintById(complaint.complaintId);
    } catch (err: any) {
      setRequestFeedback(err.message || 'Administrator status update failed.');
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!complaint) return;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const left = 48;
    let y = 56;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(6, 95, 70);
    doc.text('ECOGUARDIAN — OFFICIAL COMPLAINT ACKNOWLEDGEMENT', left, y);

    y += 20;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.text(
      'AI-Powered Environmental Monitoring and Hazard Management System · Detect Today, Protect Tomorrow',
      left,
      y
    );

    y += 18;
    doc.setDrawColor(210, 210, 210);
    doc.line(left, y, 547, y);

    y += 26;
    doc.setFontSize(11);
    doc.setTextColor(25, 25, 25);

    const fields: Array<[string, string]> = [
      ['Unique Complaint ID:', complaint.complaintId],
      ['Submission Date:', new Date(complaint.createdAt).toLocaleString()],
      ['Hazard Category:', complaint.category],
      ['Priority Level:', complaint.priority],
      ['Current Resolution Status:', complaint.status],
      ['Assigned Department:', complaint.assignedDepartment || 'Pending Assignment'],
      ['Watershed / Zone:', complaint.zone],
      ['Landmark Location:', complaint.locationName],
      [
        'GPS Coordinates:',
        `${complaint.coordinates.lat}, ${complaint.coordinates.lng}`,
      ],
      ['Data Provenance:', formatOriginLabel(complaint.dataOrigin)],
    ];

    for (const [k, v] of fields) {
      doc.setFont('helvetica', 'bold');
      doc.text(k, left, y);
      doc.setFont('helvetica', 'normal');
      doc.text(String(v), left + 165, y);
      y += 18;
    }

    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.text('Complaint Title & Citizen Observation:', left, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    const descLines = doc.splitTextToSize(
      `${complaint.title} — ${complaint.description}`,
      495
    );
    doc.text(descLines, left, y);
    y += descLines.length * 14 + 14;

    if (complaint.aiAssessment?.classifiedCategory) {
      doc.setFont('helvetica', 'bold');
      doc.text('Preliminary AI Triage Summary:', left, y);
      y += 16;
      doc.setFont('helvetica', 'normal');
      const aiText = `Suggested Category: ${complaint.aiAssessment.classifiedCategory} (${complaint.aiAssessment.confidenceLevel}, ${complaint.aiAssessment.confidenceScore}%) · Method: ${complaint.aiAssessment.analysisMethod}`;
      doc.text(doc.splitTextToSize(aiText, 495), left, y);
      y += 28;
    }

    doc.setFont('helvetica', 'bold');
    doc.text('Recorded Status Audit Trail:', left, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const ev of timeline.slice(0, 6)) {
      const line = `${new Date(ev.timestamp).toLocaleString()} — ${ev.newStatus} (${ev.updatedByName}): ${ev.note}`;
      const wrapped = doc.splitTextToSize(line, 495);
      doc.text(wrapped, left, y);
      y += wrapped.length * 12 + 6;
    }

    y += 16;
    doc.setFontSize(8.5);
    doc.setTextColor(110, 110, 110);
    doc.text(
      doc.splitTextToSize(
        'Disclaimer: Preliminary AI assessments are decision-support suggestions and do not replace physical sampling or certified laboratory testing. Private citizen account credentials are excluded from public acknowledgements.',
        495
      ),
      left,
      Math.min(y, 780)
    );

    doc.save(`EcoGuardian_Acknowledgement_${complaint.complaintId}.pdf`);
  };

  const currentStageIndex = complaint
    ? TIMELINE_STAGES.indexOf(complaint.status as ComplaintStatus)
    : -1;

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-10 space-y-8">
      {/* Search Header */}
      <div className="border-b border-stone-200 pb-6 space-y-4">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            Hazard Priority & Accountable Resolution Audit
          </div>
          <h1 className="text-3xl font-bold font-display text-stone-950 mt-1">
            Track Environmental Complaint Status
          </h1>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadComplaintById(queryId);
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-2xl"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryId}
              onChange={(e) => setQueryId(e.target.value)}
              placeholder="Enter Complaint ID (e.g., EG-2026-1001)"
              className="w-full pl-9 pr-4 py-2.5 text-sm font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Searching...' : 'Search Complaint ID'}
          </button>
        </form>

        {recentIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
            <span>Quick lookup IDs:</span>
            {recentIds.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setQueryId(id);
                  loadComplaintById(id);
                }}
                className={`font-mono px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                  complaint?.complaintId === id
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300 font-semibold'
                    : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {id}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
          {error}
        </div>
      )}

      {requestFeedback && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-900">
          {requestFeedback}
        </div>
      )}

      {complaint && (
        <div className="space-y-8">
          {/* Interactive 6-Stage Resolution Stepper */}
          <div className="bg-white border border-stone-200 rounded-2xl p-7 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono font-semibold text-emerald-800">
                  {complaint.complaintId} · {formatOriginLabel(complaint.dataOrigin)}
                </div>
                <h2 className="text-xl font-bold font-display text-stone-950 mt-0.5">
                  Interactive Complaint Resolution Timeline
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleRequestStatusUpdate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-800 bg-stone-100 rounded-lg hover:bg-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>Request Status Update</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Acknowledgement PDF</span>
                </button>
              </div>
            </div>

            {complaint.status === 'Rejected' ? (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900">
                <strong>Complaint Marked Rejected during Verification:</strong>{' '}
                {complaint.verificationNotes || 'Insufficient verifiable field evidence.'}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {TIMELINE_STAGES.map((stage, idx) => {
                  const completed = currentStageIndex >= idx;
                  const isCurrent = currentStageIndex === idx;
                  return (
                    <div
                      key={stage}
                      className={`p-3.5 rounded-xl border transition-colors ${
                        isCurrent
                          ? 'bg-emerald-900 text-white border-emerald-900'
                          : completed
                            ? 'bg-emerald-50/80 text-emerald-950 border-emerald-200'
                            : 'bg-stone-50 text-stone-400 border-stone-200'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                        <span>0{idx + 1}</span>
                        {completed ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 shrink-0 opacity-60" />
                        )}
                      </div>
                      <div className="text-xs font-semibold leading-snug">{stage}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Main Details + Audit History Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-stone-200 rounded-2xl p-7 space-y-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                  <span className="font-semibold text-stone-900">{complaint.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>Priority: {complaint.priority}</span>
                  <span aria-hidden="true">·</span>
                  <span>Submitted {new Date(complaint.createdAt).toLocaleString()}</span>
                </div>

                <h3 className="text-xl font-bold font-display text-stone-950">
                  {complaint.title}
                </h3>
                <p className="text-sm text-stone-700 leading-relaxed">{complaint.description}</p>

                <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-1.5 text-xs text-stone-700">
                  <div className="flex items-center gap-1.5 font-semibold text-stone-900">
                    <MapPin className="w-3.5 h-3.5 text-emerald-800" />
                    <span>
                      {complaint.locationName} · {complaint.zone}
                    </span>
                  </div>
                  <div className="font-mono text-stone-500">
                    GPS: {complaint.coordinates.lat}, {complaint.coordinates.lng} · Assigned Dept:{' '}
                    {complaint.assignedDepartment}
                  </div>
                </div>

                {complaint.imageUrl && (
                  <div className="rounded-xl overflow-hidden border border-stone-200 h-60">
                    <SafeImage
                      src={complaint.imageUrl}
                      alt={complaint.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {complaint.aiAssessment?.classifiedCategory && (
                  <div className="p-5 bg-stone-50 border border-stone-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-stone-900">
                        AI Preliminary Assessment ({complaint.aiAssessment.classifiedCategory})
                      </span>
                      <span className="font-mono text-emerald-800">
                        {complaint.aiAssessment.confidenceLevel} (
                        {complaint.aiAssessment.confidenceScore}%)
                      </span>
                    </div>
                    {complaint.aiAssessment.suggestedActions?.length > 0 && (
                      <ul className="space-y-1 text-xs text-stone-600">
                        {complaint.aiAssessment.suggestedActions.map((s, idx) => (
                          <li key={idx}>· {s}</li>
                        ))}
                      </ul>
                    )}
                    {complaint.aiAssessment.disclaimer && (
                      <p className="text-[11px] text-stone-500 pt-1">
                        {complaint.aiAssessment.disclaimer}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Similar Complaints in Same Geographical Zone (Privacy Safe) */}
              <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                <div>
                  <h3 className="text-base font-bold font-display text-stone-950">
                    Similar Reports in {complaint.zone}
                  </h3>
                  <p className="text-xs text-stone-500">
                    Showing co-located watershed reports with private citizen account information
                    redacted.
                  </p>
                </div>

                {similarComplaints.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    No other active complaints recorded in {complaint.zone}.
                  </p>
                ) : (
                  <div className="divide-y divide-stone-200">
                    {similarComplaints.map((sim) => (
                      <button
                        key={sim.complaintId}
                        type="button"
                        onClick={() => {
                          setQueryId(sim.complaintId);
                          loadComplaintById(sim.complaintId);
                        }}
                        className="w-full text-left py-3 hover:bg-stone-50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                      >
                        <div>
                          <div className="text-xs font-mono font-semibold text-emerald-900">
                            {sim.complaintId} · {sim.category}
                          </div>
                          <div className="text-sm font-medium text-stone-900">{sim.title}</div>
                          <div className="text-xs text-stone-500">{sim.locationName}</div>
                        </div>
                        <span className="text-xs font-medium text-stone-700 shrink-0">
                          {sim.status}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Timestamped MongoDB Audit Log + Admin Status Controls */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                <h3 className="text-base font-bold font-display text-stone-950">
                  Timestamped Status History
                </h3>
                {timeline.length === 0 ? (
                  <p className="text-xs text-stone-500">No history entries recorded.</p>
                ) : (
                  <div className="space-y-4">
                    {timeline.map((ev, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl space-y-1"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-stone-900">{ev.newStatus}</span>
                          <span className="font-mono text-[11px] text-stone-500">
                            {new Date(ev.timestamp).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-stone-700">{ev.note}</p>
                        <div className="text-[11px] text-stone-500">
                          Logged by: {ev.updatedByName} ({ev.updatedByRole})
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {user?.role === 'admin' && (
                <form
                  onSubmit={handleAdminTimelineUpdate}
                  className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
                >
                  <div>
                    <div className="text-xs font-medium text-emerald-800">
                      Administrator Authorization Active
                    </div>
                    <h3 className="text-base font-bold font-display text-stone-950">
                      Update Resolution Stage
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        New Status
                      </label>
                      <select
                        value={adminStatus}
                        onChange={(e) => setAdminStatus(e.target.value as ComplaintStatus)}
                        className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                      >
                        {TIMELINE_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                        <option value="Rejected">Rejected</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Priority Level
                      </label>
                      <select
                        value={adminPriority}
                        onChange={(e) => setAdminPriority(e.target.value as PriorityLevel)}
                        className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                      >
                        <option value="Low">Low</option>
                        <option value="Moderate">Moderate</option>
                        <option value="High">High</option>
                        <option value="Critical">Critical</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Assigned Department
                    </label>
                    <select
                      value={adminDept}
                      onChange={(e) => setAdminDept(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                    >
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Official Status Remark
                    </label>
                    <textarea
                      rows={2}
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      placeholder="Describe verification finding or departmental action..."
                      className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingAdmin}
                    className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
                  >
                    {savingAdmin ? 'Recording Update...' : 'Save Status Update to Database'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
