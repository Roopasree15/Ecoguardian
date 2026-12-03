import React, { useState } from 'react';
import { Leaf, Menu, X } from 'lucide-react';
import type { AuthUser, PageRoute } from '../types';
import type { NavigateFn } from '../api';

interface LayoutProps {
  currentRoute: PageRoute;
  user: AuthUser | null;
  onNavigate: NavigateFn;
  onLogout: () => void;
  children: React.ReactNode;
}

const ALL_PAGES: Array<{ route: PageRoute; label: string; htmlAlias: string }> = [
  { route: 'home', label: 'Home', htmlAlias: 'index.html' },
  { route: 'about', label: 'About', htmlAlias: 'about.html' },
  { route: 'portal', label: 'Citizen Portal', htmlAlias: 'portal.html' },
  { route: 'report', label: 'Report Issue', htmlAlias: 'report.html' },
  { route: 'ai-detection', label: 'AI Detection', htmlAlias: 'ai-detection.html' },
  { route: 'assistant', label: 'AI Advisor', htmlAlias: 'assistant.html' },
  { route: 'map', label: 'Hazard Map', htmlAlias: 'map.html' },
  { route: 'dashboard', label: 'Dashboard', htmlAlias: 'dashboard.html' },
  { route: 'zone-scorecard', label: 'Zone Scorecards', htmlAlias: 'zone-scorecard.html' },
  { route: 'campaigns', label: 'Campaigns', htmlAlias: 'campaigns.html' },
  { route: 'risk-analysis', label: 'Risk Analysis', htmlAlias: 'risk-analysis.html' },
  { route: 'alerts', label: 'Alerts', htmlAlias: 'alerts.html' },
  { route: 'track', label: 'Track Status', htmlAlias: 'track.html' },
  { route: 'admin', label: 'Admin Console', htmlAlias: 'admin.html' },
  { route: 'login', label: 'Account', htmlAlias: 'login.html' },
];

export const SafeImage: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}> = ({ src, alt, className = '', fallbackLabel }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-emerald-950 via-emerald-900 to-stone-900 text-emerald-100 p-6 text-center ${className}`}
      >
        <Leaf className="w-8 h-8 text-emerald-400 mb-2 opacity-80" />
        <span className="text-xs font-medium tracking-tight text-emerald-100/90 max-w-[220px]">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const Layout: React.FC<LayoutProps> = ({
  currentRoute,
  user,
  onNavigate,
  onLogout,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryLinks: Array<{ route: PageRoute; label: string }> = [
    { route: 'report', label: 'Report Issue' },
    { route: 'ai-detection', label: 'AI Detection' },
    { route: 'map', label: 'Hazard Map' },
    { route: 'dashboard', label: 'Dashboard' },
    { route: 'track', label: 'Track Status' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-[1360px] mx-auto flex items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single clean text element wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-xl font-bold font-display tracking-tight text-emerald-950 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-700"
          >
            EcoGuardian
          </button>

          {/* Zone 2: 5 concise single-line text navigation links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600"
          >
            {primaryLinks.map((item) => {
              const active = currentRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-emerald-700 text-emerald-950 font-semibold'
                      : 'border-transparent hover:text-emerald-900 hover:border-stone-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action (plus mobile menu button on small screens) */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate(user.role === 'admin' ? 'admin' : 'portal')}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.role === 'admin' ? 'Admin Console' : 'Citizen Portal'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Navigation Menu"
              className="md:hidden p-2 rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Sub-Navigation Strip (Preserving all 12 EcoGuardian Modules cleanly below header) */}
      <div className="bg-stone-100/80 border-b border-stone-200">
        <div className="max-w-[1360px] mx-auto px-6 py-2 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-1">
            {ALL_PAGES.map((page) => {
              const isCurrent = currentRoute === page.route;
              return (
                <button
                  key={page.route}
                  type="button"
                  onClick={() => {
                    onNavigate(page.route);
                    setMobileMenuOpen(false);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-white text-emerald-950 shadow-xs border border-stone-200/80'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-white/60'
                  }`}
                >
                  {page.label}
                </button>
              );
            })}
          </div>

          {user && (
            <div className="hidden lg:flex items-center gap-3 text-xs text-stone-600 whitespace-nowrap shrink-0">
              <span>{user.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-800 capitalize">{user.role}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onLogout}
                className="text-stone-700 underline hover:text-red-700 cursor-pointer"
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-b border-stone-200 px-6 py-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {ALL_PAGES.map((page) => (
              <button
                key={page.route}
                type="button"
                onClick={() => {
                  onNavigate(page.route);
                  setMobileMenuOpen(false);
                }}
                className={`text-left px-3 py-2 text-sm rounded-md whitespace-nowrap truncate ${
                  currentRoute === page.route
                    ? 'bg-emerald-50 text-emerald-900 font-semibold'
                    : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                {page.label}
              </button>
            ))}
          </div>
          {user && (
            <div className="pt-3 border-t border-stone-200 flex items-center justify-between text-xs text-stone-600">
              <span>
                Signed in as <strong>{user.name}</strong> ({user.role})
              </span>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  setMobileMenuOpen(false);
                }}
                className="text-red-700 font-medium underline"
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white border-t border-stone-200 mt-16">
        <div className="max-w-[1360px] mx-auto px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-8 border-b border-stone-200">
            <div className="md:col-span-2 space-y-3">
              <div className="text-lg font-bold font-display text-emerald-950">
                EcoGuardian
              </div>
              <p className="text-sm text-stone-600 max-w-md leading-relaxed">
                AI-Powered Environmental Monitoring and Hazard Management System. Combining
                citizen observations, multimodal hazard triage, spatial hotspot mapping, and
                accountable municipal action.
              </p>
              <p className="text-xs font-medium text-emerald-800 tracking-wide">
                Detect Today, Protect Tomorrow.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-stone-900 mb-3">
                Citizen & Field Modules
              </h3>
              <ul className="space-y-2 text-sm text-stone-600">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('report')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    Report Environmental Issue
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('ai-detection')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    AI Image Analysis Lab
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('track')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    Track Complaint Timeline
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('assistant')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    EcoGuardian AI Advisor
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('campaigns')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    Environmental Campaigns
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('portal')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    Citizen Portal & Queries
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-stone-900 mb-3">
                Monitoring & Governance
              </h3>
              <ul className="space-y-2 text-sm text-stone-600">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('map')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    Interactive Hazard Map
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    Environmental Intelligence
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('zone-scorecard')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    Geographical Zone Scorecards
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('risk-analysis')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    Zone Risk Matrix & Stations
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('alerts')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    Public Hazard Alerts
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('about')}
                    className="hover:text-emerald-800 cursor-pointer"
                  >
                    About & Scientific Scope
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-500">
            <p>
              EcoGuardian Environmental Science Platform · AI outputs represent preliminary
              triage suggestions and require laboratory or field verification.
            </p>
            <p className="font-mono tabular-nums">EcoGuardian Municipal Registry</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
