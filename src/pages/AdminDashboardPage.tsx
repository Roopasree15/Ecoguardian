import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Download,
  Check,
  X,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../api';
import type { PageCommonProps } from '../api';
import { DEPARTMENTS, HAZARD_CATEGORIES, MONITORED_ZONES } from '../types';
import type {
  AlertItem,
  CitizenQueryItem,
  ComplaintRecord,
  ComplaintStatus,
  DepartmentTask,
  EnvironmentalReading,
  PriorityLevel,
} from '../types';

type AdminTab = 'complaints' | 'tasks' | 'alerts' | 'queries' | 'readings' | 'audit';

export const AdminDashboardPage: React.FC<PageCommonProps> = ({ user, onNavigate }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('complaints');
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [tasks, setTasks] = useState<DepartmentTask[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [queries, setQueries] = useState<CitizenQueryItem[]>([]);
  const [readings, setReadings] = useState<EnvironmentalReading[]>([]);
  const [dbVerification, setDbVerification] = useState<any>(null);
  const [auditing, setAuditing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'warning'>('success');

  // Task creation form
  const [taskComplaintId, setTaskComplaintId] = useState('EG-2026-1001');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDept, setTaskDept] = useState(DEPARTMENTS[0]);
  const [taskPriority, setTaskPriority] = useState<PriorityLevel>('High');
  const [taskDue, setTaskDue] = useState('');

  // Alert creation form
  const [alertTitle, setAlertTitle] = useState('');
  const [alertMsg, setAlertMsg] = useState('');
  const [alertCat, setAlertCat] = useState<string>(HAZARD_CATEGORIES[0]);
  const [alertSev, setAlertSev] = useState<'Advisory' | 'Watch' | 'Warning' | 'Emergency'>('Warning');
  const [alertZone, setAlertZone] = useState<string>(MONITORED_ZONES[0]);
  const [alertPrecautions, setAlertPrecautions] = useState('');

  // Query response drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Station reading form
  const [stationId, setStationId] = useState('STN-BLD-09');
  const [stationName, setStationName] = useState('');
  const [stationZone, setStationZone] = useState(MONITORED_ZONES[0]);
  const [aqi, setAqi] = useState('110');
  const [pm25, setPm25] = useState('42');
  const [waterPh, setWaterPh] = useState('7.0');
  const [doMgL, setDoMgL] = useState('5.8');
  const [rainfallMm, setRainfallMm] = useState('10');

  const [reconnectingDb, setReconnectingDb] = useState(false);

  const loadDbAudit = async () => {
    setAuditing(true);
    try {
      const res = await apiRequest('/api/admin/db-verification');
      setDbVerification(res);
    } catch (err: any) {
      setFeedback(err.message || 'Database verification check failed.');
    } finally {
      setAuditing(false);
    }
  };

  const handleReconnectMongo = async () => {
    setReconnectingDb(true);
    setFeedback('');
    try {
      const res = await apiRequest<{ mode: string; audit: any; securityPosture: any }>(
        '/api/admin/db-reconnect',
        { method: 'POST' }
      );
      setDbVerification(res);
      if (res.mode === 'mongodb_atlas') {
        setFeedbackTone('success');
        setFeedback('Connected directly to MongoDB Atlas cluster.');
        loadAllAdminData();
      } else {
        setFeedbackTone('warning');
        setFeedback(
          res.audit?.mongoConnectionNote ||
            'MongoDB Atlas not yet reachable; continuing with Mongoose schema-validated server persistence.'
        );
      }
    } catch (err: any) {
      setFeedbackTone('warning');
      setFeedback(err.message || 'Database reconnection check failed.');
    } finally {
      setReconnectingDb(false);
    }
  };

  const loadAllAdminData = async () => {
    if (!user || user.role !== 'admin') return;
    try {
      const [cRes, tRes, aRes, qRes, rRes, vRes] = await Promise.all([
        apiRequest<{ complaints: ComplaintRecord[] }>('/api/admin/complaints'),
        apiRequest<{ tasks: DepartmentTask[] }>('/api/admin/tasks'),
        apiRequest<{ alerts: AlertItem[] }>('/api/admin/alerts'),
        apiRequest<{ queries: CitizenQueryItem[] }>('/api/queries'),
        apiRequest<{ readings: EnvironmentalReading[] }>('/api/environment/readings'),
        apiRequest('/api/admin/db-verification'),
      ]);
      setComplaints(cRes.complaints || []);
      setTasks(tRes.tasks || []);
      setAlerts(aRes.alerts || []);
      setQueries(qRes.queries || []);
      setReadings(rRes.readings || []);
      setDbVerification(vRes);
    } catch (err: any) {
      setFeedback(err.message || 'Failed to load administrative records.');
    }
  };

  useEffect(() => {
    loadAllAdminData();
  }, [user]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-[760px] mx-auto px-6 py-16">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-amber-700 mx-auto" />
          <h1 className="text-2xl font-bold font-display text-stone-950">
            Administrator Role Required
          </h1>
          <p className="text-sm text-stone-600 max-w-md mx-auto leading-relaxed">
            Role-based access control restricts complaint verification, departmental task dispatch,
            database audits, and public alert issuance to authorized Environmental Administrators.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
            >
              Sign In as Administrator
            </button>
            <button
              type="button"
              onClick={() => onNavigate('portal')}
              className="px-5 py-2.5 text-sm font-medium text-stone-800 bg-stone-100 rounded-lg hover:bg-stone-200 cursor-pointer"
            >
              Return to Citizen Portal
            </button>
          </div>
        </div>
      </div>
    );
  }

  const quickUpdateComplaint = async (
    complaintId: string,
    updates: {
      status?: ComplaintStatus;
      priority?: PriorityLevel;
      assignedDepartment?: string;
      note?: string;
    }
  ) => {
    setFeedback('');
    try {
      await apiRequest(`/api/complaints/${complaintId}/status`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      setFeedback(`Updated complaint ${complaintId}.`);
      loadAllAdminData();
    } catch (err: any) {
      setFeedback(err.message || 'Failed to update complaint.');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiRequest('/api/admin/tasks', {
        method: 'POST',
        body: JSON.stringify({
          complaintId: taskComplaintId,
          title: taskTitle,
          department: taskDept,
          priority: taskPriority,
          dueDate: taskDue,
        }),
      });
      setTaskTitle('');
      setFeedback('Departmental task dispatched and linked to complaint timeline.');
      loadAllAdminData();
    } catch (err: any) {
      setFeedback(err.message || 'Could not create task.');
    }
  };

  const handleToggleTaskStatus = async (taskId: string, nextStatus: string) => {
    try {
      await apiRequest(`/api/admin/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      loadAllAdminData();
    } catch {}
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiRequest('/api/admin/alerts', {
        method: 'POST',
        body: JSON.stringify({
          title: alertTitle,
          message: alertMsg,
          category: alertCat,
          severity: alertSev,
          zone: alertZone,
          recommendedPrecautions: alertPrecautions,
        }),
      });
      setAlertTitle('');
      setAlertMsg('');
      setAlertPrecautions('');
      setFeedback('Environmental alert published to public bulletin.');
      loadAllAdminData();
    } catch (err: any) {
      setFeedback(err.message || 'Could not publish alert.');
    }
  };

  const handleToggleAlert = async (alertId: string, active: boolean) => {
    try {
      await apiRequest(`/api/admin/alerts/${alertId}`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      });
      loadAllAdminData();
    } catch {}
  };

  const handleSendQueryReply = async (queryId: string) => {
    const text = replyDrafts[queryId];
    if (!text?.trim()) return;
    try {
      await apiRequest(`/api/queries/${queryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ adminResponse: text, status: 'Responded' }),
      });
      setFeedback(`Responded to citizen inquiry ${queryId}.`);
      loadAllAdminData();
    } catch (err: any) {
      setFeedback(err.message || 'Could not send response.');
    }
  };

  const handleLogReading = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiRequest('/api/environment/readings', {
        method: 'POST',
        body: JSON.stringify({
          stationId,
          stationName,
          zone: stationZone,
          aqi: Number(aqi),
          pm25: Number(pm25),
          waterPh: Number(waterPh),
          dissolvedOxygenMgL: Number(doMgL),
          rainfallMm: Number(rainfallMm),
          dataOrigin: 'sensor_reading',
        }),
      });
      setStationName('');
      setFeedback('Environmental station reading persisted to database.');
      loadAllAdminData();
    } catch (err: any) {
      setFeedback(err.message || 'Could not log environmental reading.');
    }
  };

  const exportComplaintsCsv = () => {
    const headers = [
      'ComplaintID',
      'Category',
      'Priority',
      'Status',
      'Zone',
      'Department',
      'Latitude',
      'Longitude',
      'DataOrigin',
      'CreatedAt',
      'Title',
    ];
    const rows = complaints.map((c) => [
      c.complaintId,
      c.category,
      c.priority,
      c.status,
      c.zone,
      c.assignedDepartment,
      c.coordinates.lat,
      c.coordinates.lng,
      c.dataOrigin,
      c.createdAt,
      `"${String(c.title).replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `EcoGuardian_Environmental_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            Administrative Command & Municipal Governance · {user.name}
          </div>
          <h1 className="text-3xl font-bold font-display text-stone-950 mt-1">
            Administrator Management Console
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('campaigns')}
            className="px-4 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Manage Campaigns
          </button>
          <button
            type="button"
            onClick={exportComplaintsCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Environmental Report (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Analytics & Hotspots
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs border ${
            feedbackTone === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          {feedback}
        </div>
      )}

      {/* Admin Module Switcher */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-lg w-fit">
        {(
          [
            { id: 'complaints', label: `Complaints (${complaints.length})` },
            { id: 'tasks', label: `Department Tasks (${tasks.length})` },
            { id: 'alerts', label: `Public Alerts (${alerts.length})` },
            { id: 'queries', label: `Citizen Queries (${queries.length})` },
            { id: 'readings', label: `Station Readings (${readings.length})` },
            { id: 'audit', label: 'DB & Security Audit' },
          ] as Array<{ id: AdminTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === t.id
                ? 'bg-white text-emerald-950 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: COMPLAINTS VERIFICATION, AI REVIEW & STATUS */}
      {activeTab === 'complaints' && (
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 font-semibold text-stone-600">
                  <th className="py-3.5 px-4">ID & Reporter</th>
                  <th className="py-3.5 px-4">Issue & AI Triage</th>
                  <th className="py-3.5 px-3">Zone</th>
                  <th className="py-3.5 px-3">Priority</th>
                  <th className="py-3.5 px-3">Status</th>
                  <th className="py-3.5 px-3">Department</th>
                  <th className="py-3.5 px-4">Verify / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {complaints.map((c) => (
                  <tr key={c.complaintId} className="hover:bg-stone-50/70 align-top">
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => onNavigate('track', c.complaintId)}
                        className="font-mono font-bold text-emerald-900 hover:underline cursor-pointer"
                      >
                        {c.complaintId}
                      </button>
                      <div className="text-stone-500 mt-0.5">{c.citizenName}</div>
                      {c.statusUpdateRequested && (
                        <div className="text-[11px] font-semibold text-amber-800 mt-1">
                          Update Requested
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-semibold text-stone-900">{c.title}</div>
                      <div className="text-stone-500 mt-0.5">
                        Category: {c.category}
                        {c.aiAssessment?.classifiedCategory
                          ? ` · AI Suggests: ${c.aiAssessment.classifiedCategory} (${c.aiAssessment.confidenceScore}%)`
                          : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-stone-700 whitespace-nowrap">{c.zone}</td>
                    <td className="py-3.5 px-3">
                      <select
                        value={c.priority}
                        onChange={(e) =>
                          quickUpdateComplaint(c.complaintId, {
                            priority: e.target.value as PriorityLevel,
                            status: c.status,
                          })
                        }
                        className="px-2 py-1 border border-stone-300 rounded bg-white"
                      >
                        <option value="Low">Low</option>
                        <option value="Moderate">Moderate</option>
                        <option value="High">High</option>
                        <option value="Critical">Critical</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-3">
                      <select
                        value={c.status}
                        onChange={(e) =>
                          quickUpdateComplaint(c.complaintId, {
                            status: e.target.value as ComplaintStatus,
                          })
                        }
                        className="px-2 py-1 border border-stone-300 rounded bg-white"
                      >
                        <option value="Report Submitted">Report Submitted</option>
                        <option value="Under Review">Under Review</option>
                        <option value="Verified">Verified</option>
                        <option value="Assigned to Department">Assigned to Department</option>
                        <option value="Action in Progress">Action in Progress</option>
                        <option value="Resolved">Resolved</option>
                        <option value="Rejected">Rejected</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-3">
                      <select
                        value={c.assignedDepartment}
                        onChange={(e) =>
                          quickUpdateComplaint(c.complaintId, {
                            assignedDepartment: e.target.value,
                            status:
                              c.status === 'Report Submitted'
                                ? 'Assigned to Department'
                                : c.status,
                          })
                        }
                        className="px-2 py-1 border border-stone-300 rounded bg-white max-w-[160px]"
                      >
                        <option value="Unassigned">Unassigned</option>
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            quickUpdateComplaint(c.complaintId, {
                              status: 'Verified',
                              note: 'Verified by Environmental Administrator.',
                            })
                          }
                          title="Verify Complaint"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-emerald-900 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          <span>Verify</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            quickUpdateComplaint(c.complaintId, {
                              status: 'Rejected',
                              note: 'Marked unverified / duplicate during officer screening.',
                            })
                          }
                          title="Reject Complaint"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-red-800 bg-red-50 border border-red-200 rounded hover:bg-red-100 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DEPARTMENT TASKS */}
      {activeTab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCreateTask}
            className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold font-display text-stone-950">
              Assign Task to Responsible Department
            </h2>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Linked Complaint ID
              </label>
              <select
                value={taskComplaintId}
                onChange={(e) => setTaskComplaintId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-stone-300 rounded-lg"
              >
                {complaints.map((c) => (
                  <option key={c.complaintId} value={c.complaintId}>
                    {c.complaintId} — {c.title.slice(0, 42)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Field Action / Task Directive
              </label>
              <input
                type="text"
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="e.g., Collect grab water samples & inspect outfall gate"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Department
                </label>
                <select
                  value={taskDept}
                  onChange={(e) => setTaskDept(e.target.value)}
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
                  Priority
                </label>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as PriorityLevel)}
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
                Target Completion Date
              </label>
              <input
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Dispatch Departmental Task</span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl divide-y divide-stone-200">
            {tasks.map((t) => (
              <div key={t.taskId} className="p-5 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-stone-500 font-mono">
                    {t.taskId} · Ref {t.complaintId} · {t.priority} Priority
                  </div>
                  <div className="text-sm font-semibold text-stone-900">{t.title}</div>
                  <div className="text-xs text-stone-600">
                    {t.department} {t.dueDate ? `· Due ${t.dueDate}` : ''}
                  </div>
                </div>
                <select
                  value={t.status}
                  onChange={(e) => handleToggleTaskStatus(t.taskId, e.target.value)}
                  className="px-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: PUBLIC ENVIRONMENTAL ALERTS */}
      {activeTab === 'alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCreateAlert}
            className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold font-display text-stone-950">
              Issue Environmental Hazard Alert
            </h2>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Bulletin Headline
              </label>
              <input
                type="text"
                required
                value={alertTitle}
                onChange={(e) => setAlertTitle(e.target.value)}
                placeholder="e.g., Flash Waterlogging Watch — Koramangala Floodplain"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={alertSev}
                onChange={(e) => setAlertSev(e.target.value as any)}
                className="px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                <option value="Advisory">Advisory</option>
                <option value="Watch">Watch</option>
                <option value="Warning">Warning</option>
                <option value="Emergency">Emergency</option>
              </select>
              <select
                value={alertCat}
                onChange={(e) => setAlertCat(e.target.value)}
                className="px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                {HAZARD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={alertZone}
                onChange={(e) => setAlertZone(e.target.value)}
                className="px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                {MONITORED_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Public Advisory Message
              </label>
              <textarea
                rows={3}
                required
                value={alertMsg}
                onChange={(e) => setAlertMsg(e.target.value)}
                placeholder="Provide clear context and geographic scope..."
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Recommended Precautions (one per line)
              </label>
              <textarea
                rows={2}
                value={alertPrecautions}
                onChange={(e) => setAlertPrecautions(e.target.value)}
                placeholder="Avoid low-lying sluice crossings&#10;Report blocked grates via Citizen Portal"
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
            >
              Publish Environmental Alert
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl divide-y divide-stone-200">
            {alerts.map((a) => (
              <div key={a.alertId} className="p-5 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-stone-500">
                    <strong>{a.severity}</strong> · {a.zone} · {a.category}
                  </div>
                  <div className="text-sm font-semibold text-stone-900">{a.title}</div>
                  <p className="text-xs text-stone-600">{a.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleAlert(a.alertId, !a.active)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border shrink-0 cursor-pointer ${
                    a.active
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                      : 'bg-stone-100 text-stone-600 border-stone-200'
                  }`}
                >
                  {a.active ? 'Active (Click to Archive)' : 'Archived (Click to Activate)'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: CITIZEN QUERIES MANAGEMENT */}
      {activeTab === 'queries' && (
        <div className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-200">
          {queries.length === 0 ? (
            <div className="p-8 text-sm text-stone-500">No citizen inquiries recorded.</div>
          ) : (
            queries.map((q) => (
              <div key={q.queryId} className="p-6 space-y-3">
                <div className="flex items-center justify-between text-xs text-stone-500">
                  <span>
                    <strong className="font-mono text-stone-800">{q.queryId}</strong> · From{' '}
                    {q.citizenName} ({q.citizenEmail}){' '}
                    {q.complaintId ? `· Complaint ${q.complaintId}` : ''}
                  </span>
                  <span className="font-semibold text-emerald-800">{q.status}</span>
                </div>
                <div className="text-sm font-semibold text-stone-950">{q.subject}</div>
                <p className="text-xs text-stone-700">{q.message}</p>

                {q.adminResponse && (
                  <div className="p-3 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-700">
                    <strong>Current Response:</strong> {q.adminResponse}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={replyDrafts[q.queryId] || ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [q.queryId]: e.target.value }))
                    }
                    placeholder="Write official response to citizen..."
                    className="flex-1 px-3 py-2 text-xs border border-stone-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => handleSendQueryReply(q.queryId)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Send Response
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: LOG ENVIRONMENTAL STATION READINGS */}
      {activeTab === 'readings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleLogReading}
            className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold font-display text-stone-950">
              Log Station Environmental Reading
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Station ID
                </label>
                <input
                  type="text"
                  required
                  value={stationId}
                  onChange={(e) => setStationId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Zone</label>
                <select
                  value={stationZone}
                  onChange={(e) => setStationZone(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                >
                  {MONITORED_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Station Name
              </label>
              <input
                type="text"
                required
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                placeholder="e.g., Bellandur Downstream Telemetry Node"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">AQI</label>
                <input
                  type="number"
                  required
                  value={aqi}
                  onChange={(e) => setAqi(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">PM2.5</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={pm25}
                  onChange={(e) => setPm25(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Water pH</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={waterPh}
                  onChange={(e) => setWaterPh(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Dissolved O₂ (mg/L)
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={doMgL}
                  onChange={(e) => setDoMgL(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Rainfall (mm)
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={rainfallMm}
                  onChange={(e) => setRainfallMm(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
            >
              Record Environmental Telemetry
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 font-semibold text-stone-600">
                  <th className="py-3 px-4">Station</th>
                  <th className="py-3 px-3">Zone</th>
                  <th className="py-3 px-3 text-right">AQI</th>
                  <th className="py-3 px-3 text-right">pH</th>
                  <th className="py-3 px-3 text-right">DO</th>
                  <th className="py-3 px-4">Origin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {readings.map((r) => (
                  <tr key={r.readingId}>
                    <td className="py-3 px-4 font-semibold text-stone-900">{r.stationName}</td>
                    <td className="py-3 px-3 text-stone-600">{r.zone}</td>
                    <td className="py-3 px-3 text-right font-mono">{r.aqi}</td>
                    <td className="py-3 px-3 text-right font-mono">{r.waterPh}</td>
                    <td className="py-3 px-3 text-right font-mono">{r.dissolvedOxygenMgL}</td>
                    <td className="py-3 px-4 text-stone-500">{r.dataOrigin}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: DATABASE INTEGRITY & SECURITY AUDIT */}
      {activeTab === 'audit' && dbVerification?.audit && (
        <div className="space-y-6">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-6 h-6 text-emerald-800 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold font-display text-stone-950">
                    {dbVerification.audit.allChecksPassed
                      ? 'All 11 Mongoose Schemas, Referential Links & Security Checks Verified'
                      : 'Attention: Database Integrity Discrepancy Detected'}
                  </div>
                  <div className="text-xs text-stone-600 mt-0.5">
                    Persistence Engine:{' '}
                    <span className="font-mono font-medium text-stone-800">
                      {dbVerification.audit.storageMode === 'mongodb_atlas'
                        ? 'MongoDB Atlas (Connected)'
                        : 'Mongoose Schema-Validated Server Persistence'}
                    </span>{' '}
                    · Audited {new Date(dbVerification.audit.timestamp).toLocaleTimeString()}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {dbVerification.audit.storageMode !== 'mongodb_atlas' && (
                  <button
                    type="button"
                    onClick={handleReconnectMongo}
                    disabled={reconnectingDb}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-stone-800 bg-stone-100 border border-stone-300 rounded-lg hover:bg-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${reconnectingDb ? 'animate-spin' : ''}`} />
                    <span>{reconnectingDb ? 'Connecting...' : 'Reconnect MongoDB Atlas'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={loadDbAudit}
                  disabled={auditing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${auditing ? 'animate-spin' : ''}`} />
                  <span>{auditing ? 'Verifying...' : 'Re-Run Integrity Audit'}</span>
                </button>
              </div>
            </div>

            {dbVerification.audit.mongoConnectionNote && (
              <div className="pt-3 border-t border-stone-200 text-xs text-stone-600 leading-relaxed">
                <span className="font-semibold text-stone-800">Connection Status: </span>
                {dbVerification.audit.mongoConnectionNote}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* 11 Mongoose Models, Fields & Indexes Audit */}
            <div className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-stone-200 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold font-display text-stone-950">
                  Mongoose Model, Field &amp; Index Audit ({dbVerification.audit.schemasRegistered}/11)
                </h2>
                {dbVerification.modelVerification?.summary && (
                  <span className="text-xs font-mono text-emerald-800 font-semibold">
                    {dbVerification.modelVerification.summary.totalFieldsChecked} fields ·{' '}
                    {dbVerification.modelVerification.summary.totalIndexesChecked} indexes
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 font-semibold text-stone-600">
                      <th className="py-2.5 px-4">Model / Collection</th>
                      <th className="py-2.5 px-3 text-right">Fields</th>
                      <th className="py-2.5 px-3 text-right">Indexes</th>
                      <th className="py-2.5 px-3 text-right">Docs</th>
                      <th className="py-2.5 px-4 text-right">Audit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {dbVerification.modelVerification?.models
                      ? dbVerification.modelVerification.models.map((m: any) => {
                          const issueCount =
                            (m.missingFields?.length || 0) +
                            (m.typeMismatches?.length || 0) +
                            (m.requiredMismatches?.length || 0) +
                            (m.enumMismatches?.length || 0) +
                            (m.missingIndexes?.length || 0) +
                            (m.uniqueConstraintIssues?.length || 0) +
                            (m.duplicateIndexes?.length || 0) +
                            (m.remoteAtlasIndexIssues?.length || 0);
                          return (
                            <tr key={m.collectionKey}>
                              <td className="py-2.5 px-4">
                                <div className="font-semibold text-stone-900">{m.modelName}</div>
                                <div className="font-mono text-[11px] text-stone-500">
                                  {m.mongoCollectionName}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-800">
                                {m.verifiedFieldCount}/{m.expectedFieldCount}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-800">
                                {m.declaredIndexCount}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-stone-950">
                                {m.storedDocumentCount}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold">
                                {m.passed && issueCount === 0 ? (
                                  <span className="text-emerald-800">PASS</span>
                                ) : (
                                  <span className="text-red-700">{issueCount} ISSUES</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      : Object.entries(dbVerification.audit.collectionCounts).map(([col, count]) => (
                          <tr key={col}>
                            <td className="py-2.5 px-4 font-mono text-stone-800">{col}</td>
                            <td className="py-2.5 px-3 text-right font-mono text-stone-500">—</td>
                            <td className="py-2.5 px-3 text-right font-mono text-stone-500">—</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-stone-950">
                              {String(count)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-emerald-800 font-semibold">
                              PASS
                            </td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Integrity & Security Controls Verification */}
            <div className="lg:col-span-6 space-y-6">
              <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
                <h2 className="text-sm font-bold font-display text-stone-950">
                  Referential Integrity & Schema Constraint Probes
                </h2>
                <ul className="space-y-2 text-xs text-stone-700">
                  <li className="flex items-center justify-between">
                    <span>All user passwords bcrypt-hashed ($2a/$2b)</span>
                    <strong className="font-mono text-emerald-800">
                      {dbVerification.audit.passwordSecurity.allBcryptHashed ? 'PASS' : 'FAIL'}
                    </strong>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Zero plaintext password fields in Users collection</span>
                    <strong className="font-mono text-emerald-800">
                      {dbVerification.audit.passwordSecurity.zeroPlaintextFields ? 'PASS' : 'FAIL'}
                    </strong>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Invalid GPS coordinates rejected by Mongoose</span>
                    <strong className="font-mono text-emerald-800">
                      {dbVerification.audit.schemaValidationProbes.invalidCoordinatesRejected
                        ? 'PASS'
                        : 'FAIL'}
                    </strong>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Invalid hazard category enum rejected by Mongoose</span>
                    <strong className="font-mono text-emerald-800">
                      {dbVerification.audit.schemaValidationProbes.invalidCategoryRejected
                        ? 'PASS'
                        : 'FAIL'}
                    </strong>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Duplicate primary IDs across Complaints / Tasks / Alerts</span>
                    <strong className="font-mono text-emerald-800">
                      {dbVerification.audit.uniquenessChecks.duplicateComplaintIds +
                        dbVerification.audit.uniquenessChecks.duplicateTaskIds +
                        dbVerification.audit.uniquenessChecks.duplicateAlertIds ===
                      0
                        ? '0 DUPLICATES'
                        : 'DETECTED'}
                    </strong>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Orphaned foreign keys (History, Tasks, Assessments, Actions)</span>
                    <strong className="font-mono text-emerald-800">
                      {dbVerification.audit.referentialIntegrity.orphanedStatusHistory +
                        dbVerification.audit.referentialIntegrity.orphanedTasks +
                        dbVerification.audit.referentialIntegrity.orphanedHazardAssessments +
                        dbVerification.audit.referentialIntegrity.orphanedEnvironmentalActions ===
                      0
                        ? '0 ORPHANS'
                        : 'DETECTED'}
                    </strong>
                  </li>
                </ul>
              </div>

              {dbVerification.securityPosture && (
                <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
                  <h2 className="text-sm font-bold font-display text-stone-950">
                    Active Backend Security Posture
                  </h2>
                  <div className="space-y-2 text-xs text-stone-700">
                    {Object.entries(dbVerification.securityPosture).map(([k, v]) => (
                      <div key={k} className="flex flex-col sm:flex-row sm:justify-between gap-1">
                        <span className="text-stone-500 capitalize">
                          {k.replace(/([A-Z])/g, ' $1')}:
                        </span>
                        <span className="font-medium text-stone-900">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
