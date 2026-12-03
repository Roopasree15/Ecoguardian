import React, { useEffect, useState } from 'react';
import { LogIn, UserPlus, Send, FileText, ArrowUpRight } from 'lucide-react';
import { apiRequest, setAuthToken } from '../api';
import type { PageCommonProps } from '../api';
import type { AuthUser, CitizenQueryItem, ComplaintRecord } from '../types';

export const LoginRegisterPage: React.FC<PageCommonProps> = ({
  user,
  onNavigate,
  onAuthChange,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthChange?.(res.user, res.token);
        onNavigate(res.user.role === 'admin' ? 'admin' : 'portal');
      } else {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            password,
          }),
        });
        setAuthToken(res.token);
        onAuthChange?.(res.user, res.token);
        onNavigate(res.user.role === 'admin' ? 'admin' : 'portal');
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemoAccount = (demoRole: 'citizen' | 'admin') => {
    setMode('login');
    setError('');
    if (demoRole === 'admin') {
      setEmail('admin@ecoguardian.org');
      setPassword('Admin@123');
    } else {
      setEmail('citizen@ecoguardian.org');
      setPassword('Citizen@123');
    }
  };

  return (
    <div className="max-w-[960px] mx-auto px-6 py-12">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-7 bg-white border border-stone-200 rounded-2xl p-8">
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg w-fit mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-stone-950 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-stone-950 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Create Account
            </button>
          </div>

          <h1 className="text-2xl font-bold font-display text-stone-950">
            {mode === 'login' ? 'Sign in to EcoGuardian' : 'Create Citizen Account'}
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {mode === 'login'
              ? 'Access your submitted hazard reports, status updates, or administrative console.'
              : 'Passwords are encrypted with bcrypt and sessions are protected with signed JWT tokens.'}
          </p>

          {user && (
            <div className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-center justify-between gap-4">
              <span>
                Currently signed in as <strong>{user.name}</strong> ({user.role}).
              </span>
              <button
                type="button"
                onClick={() => onNavigate(user.role === 'admin' ? 'admin' : 'portal')}
                className="font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Go to Workspace →
              </button>
            </div>
          )}

          {error && (
            <div className="mt-4 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Meera Krishnan"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.org"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'register'
                    ? '8+ chars with uppercase, lowercase & number'
                    : 'Enter your account password'
                }
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {mode === 'login' ? (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{loading ? 'Signing In...' : 'Sign In'}</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Evaluation Quick-Access Credentials Panel */}
        <div className="md:col-span-5 bg-white border border-stone-200 rounded-2xl p-7 space-y-5">
          <div>
            <h2 className="text-base font-bold font-display text-stone-950">
              Role-Based Verification Accounts
            </h2>
            <p className="mt-1 text-xs text-stone-600 leading-relaxed">
              Use these seeded accounts to test Citizen vs. Administrator permissions, or register
              a new account at any time.
            </p>
          </div>

          <div className="space-y-3">
            <div className="p-4 border border-stone-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-900">Citizen Account</span>
                <span className="text-xs text-stone-500">Standard Access</span>
              </div>
              <div className="text-xs font-mono text-stone-600">
                citizen@ecoguardian.org · Citizen@123
              </div>
              <button
                type="button"
                onClick={() => fillDemoAccount('citizen')}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Fill Citizen Credentials →
              </button>
            </div>

            <div className="p-4 border border-stone-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-900">
                  Administrator Account
                </span>
                <span className="text-xs text-emerald-800 font-medium">Full Command RBAC</span>
              </div>
              <div className="text-xs font-mono text-stone-600">
                admin@ecoguardian.org · Admin@123
              </div>
              <button
                type="button"
                onClick={() => fillDemoAccount('admin')}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Fill Administrator Credentials →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const CitizenPortalPage: React.FC<PageCommonProps> = ({ user, onNavigate }) => {
  const [myComplaints, setMyComplaints] = useState<ComplaintRecord[]>([]);
  const [queries, setQueries] = useState<CitizenQueryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [citizenName, setCitizenName] = useState(user?.name || '');
  const [citizenEmail, setCitizenEmail] = useState(user?.email || '');
  const [complaintId, setComplaintId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');

  const loadPortalData = async () => {
    setLoading(true);
    try {
      const cRes = await apiRequest<{ complaints: ComplaintRecord[] }>(
        user ? '/api/complaints?mine=true' : '/api/complaints'
      );
      setMyComplaints((cRes.complaints || []).slice(0, 8));

      if (user) {
        const qRes = await apiRequest<{ queries: CitizenQueryItem[] }>('/api/queries');
        setQueries(qRes.queries || []);
      }
    } catch {
      // Handle gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCitizenName(user?.name || '');
    setCitizenEmail(user?.email || '');
    loadPortalData();
  }, [user]);

  const handleQuerySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback('');
    try {
      await apiRequest('/api/queries', {
        method: 'POST',
        body: JSON.stringify({
          citizenName,
          citizenEmail,
          complaintId,
          subject,
          message,
        }),
      });
      setSubject('');
      setMessage('');
      setComplaintId('');
      setFeedback('Your environmental inquiry has been registered with the Municipal Desk.');
      if (user) {
        const qRes = await apiRequest<{ queries: CitizenQueryItem[] }>('/api/queries');
        setQueries(qRes.queries || []);
      }
    } catch (err: any) {
      setFeedback(err.message || 'Could not submit inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            Citizen Environmental Portal
          </div>
          <h1 className="text-3xl font-bold font-display text-stone-950 mt-1">
            {user ? `Welcome, ${user.name}` : 'Citizen Participation & Inquiry Desk'}
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Submit new hazard observations, monitor resolution progress, and communicate with
            environmental officers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('campaigns')}
            className="px-4 py-2.5 text-sm font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Campaigns & Certificates
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            + Report New Hazard
          </button>
          {!user && (
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-4 py-2.5 text-sm font-medium text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In for Personal History
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Submitted Complaints List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold font-display text-stone-950">
              {user ? 'Your Registered Hazard Reports' : 'Recent Public Registry Reports'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
            >
              Search by ID →
            </button>
          </div>

          {loading ? (
            <div className="bg-white border border-stone-200 rounded-xl p-8 text-sm text-stone-500">
              Loading complaint records...
            </div>
          ) : myComplaints.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-8 text-center space-y-3">
              <FileText className="w-7 h-7 text-stone-400 mx-auto" />
              <div className="text-sm font-medium text-stone-800">
                No hazard complaints submitted under this account yet.
              </div>
              <button
                type="button"
                onClick={() => onNavigate('report')}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg cursor-pointer"
              >
                Log First Environmental Report
              </button>
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-200">
              {myComplaints.map((c) => (
                <div
                  key={c.complaintId}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-stone-50/70 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                      <span className="font-mono font-semibold text-emerald-900">
                        {c.complaintId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{c.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{c.zone}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-stone-800">{c.status}</span>
                    </div>
                    <div className="text-sm font-semibold text-stone-950">{c.title}</div>
                    <div className="text-xs text-stone-500">
                      Priority: <strong className="text-stone-700">{c.priority}</strong> · Logged{' '}
                      {new Date(c.createdAt).toLocaleDateString()}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('track', c.complaintId)}
                    className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Track & PDF</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Citizen Queries Responses */}
          {user && (
            <div className="pt-4 space-y-3">
              <h2 className="text-lg font-bold font-display text-stone-950">
                Your Environmental Queries & Responses
              </h2>
              {queries.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-xl p-6 text-xs text-stone-500">
                  You have not submitted any inquiries yet.
                </div>
              ) : (
                <div className="bg-white border border-stone-200 rounded-2xl divide-y divide-stone-200">
                  {queries.map((q) => (
                    <div key={q.queryId} className="p-5 space-y-2">
                      <div className="flex items-center justify-between text-xs text-stone-500">
                        <span className="font-mono font-semibold text-stone-800">
                          {q.queryId} {q.complaintId ? `· Ref ${q.complaintId}` : ''}
                        </span>
                        <span className="font-medium text-emerald-800">{q.status}</span>
                      </div>
                      <div className="text-sm font-semibold text-stone-900">{q.subject}</div>
                      <p className="text-xs text-stone-600">{q.message}</p>
                      {q.adminResponse && (
                        <div className="mt-2 p-3 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-800">
                          <strong>Official Response ({q.respondedByName || 'Admin'}):</strong>{' '}
                          {q.adminResponse}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Submit Citizen Query Form */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-7 space-y-5 h-fit">
          <div>
            <h2 className="text-lg font-bold font-display text-stone-950">
              Ask the Environmental Desk
            </h2>
            <p className="text-xs text-stone-600 mt-1">
              Submit questions regarding watershed advisories, remediation schedules, or an
              existing complaint ID.
            </p>
          </div>

          {feedback && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
              {feedback}
            </div>
          )}

          <form onSubmit={handleQuerySubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={citizenEmail}
                  onChange={(e) => setCitizenEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Related Complaint ID (Optional)
              </label>
              <input
                type="text"
                value={complaintId}
                onChange={(e) => setComplaintId(e.target.value)}
                placeholder="e.g., EG-2026-1001"
                className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Subject</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Remediation schedule inquiry"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Message</label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your environmental question or follow-up request..."
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Citizen Inquiry'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
