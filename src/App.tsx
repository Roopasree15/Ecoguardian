import { useEffect, useState } from 'react';
import {
  apiRequest,
  getAuthToken,
  resolveInitialRoute,
  setAuthToken,
} from './api';
import type {
  AuthUser,
  ChatMessageItem,
  ChatRolePersona,
  ChatTaskComplexity,
  PageRoute,
} from './types';
import { Layout } from './components/Layout';
import { HomePage, AboutPage } from './pages/HomeAndAbout';
import { CitizenPortalPage, LoginRegisterPage } from './pages/AuthAndPortal';
import { ReportPage } from './pages/ReportPage';
import { AIDetectionPage } from './pages/AIDetectionPage';
import { HazardMapPage } from './pages/HazardMapPage';
import {
  AlertsPage,
  DashboardPage,
  RiskAnalysisPage,
} from './pages/DashboardAndRiskPages';
import { TrackComplaintPage } from './pages/TrackComplaintPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { EcoAdvisorDrawer, EcoAdvisorPage } from './pages/EcoAdvisorPage';
import { ZoneScorecardPage } from './pages/ZoneScorecardPage';
import { CampaignsPage } from './pages/CampaignsPage';

export default function App() {
  const [route, setRoute] = useState<PageRoute>(() => resolveInitialRoute());
  const [trackedComplaintId, setTrackedComplaintId] = useState<string | undefined>(
    undefined
  );
  const [user, setUser] = useState<AuthUser | null>(null);

  // Persistent multi-turn EcoAdvisor conversation state across all routes
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [chatPersona, setChatPersona] = useState<ChatRolePersona>('citizen_guide');
  const [chatComplexity, setChatComplexity] = useState<ChatTaskComplexity>('general');
  const [chatMapsGrounding, setChatMapsGrounding] = useState<boolean>(false);
  const [chatCoords, setChatCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [advisorDrawerOpen, setAdvisorDrawerOpen] = useState<boolean>(false);

  useEffect(() => {
    const token = getAuthToken();
    if (token) {
      apiRequest<{ user: AuthUser }>('/api/auth/me')
        .then((res) => setUser(res.user))
        .catch(() => {
          setAuthToken(null);
          setUser(null);
        });
    }

    const onHashChange = () => {
      const next = resolveInitialRoute();
      setRoute(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (nextRoute: PageRoute, paramComplaintId?: string) => {
    if (paramComplaintId) {
      setTrackedComplaintId(paramComplaintId);
    }
    setRoute(nextRoute);
    window.location.hash = `#/${nextRoute}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthChange = (nextUser: AuthUser | null, token: string | null) => {
    setAuthToken(token);
    setUser(nextUser);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    navigate('home');
  };

  const commonProps = {
    user,
    onNavigate: navigate,
    onAuthChange: handleAuthChange,
  };

  const advisorProps = {
    user,
    onNavigate: navigate,
    messages: chatMessages,
    setMessages: setChatMessages,
    persona: chatPersona,
    setPersona: setChatPersona,
    complexity: chatComplexity,
    setComplexity: setChatComplexity,
    enableMapsGrounding: chatMapsGrounding,
    setEnableMapsGrounding: setChatMapsGrounding,
    coords: chatCoords,
    setCoords: setChatCoords,
  };

  return (
    <Layout
      currentRoute={route}
      user={user}
      onNavigate={navigate}
      onLogout={handleLogout}
    >
      {route === 'home' && <HomePage {...commonProps} />}
      {route === 'about' && <AboutPage {...commonProps} />}
      {route === 'portal' && <CitizenPortalPage {...commonProps} />}
      {route === 'login' && <LoginRegisterPage {...commonProps} />}
      {route === 'report' && <ReportPage {...commonProps} />}
      {route === 'ai-detection' && <AIDetectionPage {...commonProps} />}
      {route === 'map' && <HazardMapPage {...commonProps} />}
      {route === 'dashboard' && <DashboardPage {...commonProps} />}
      {route === 'zone-scorecard' && <ZoneScorecardPage {...commonProps} />}
      {route === 'campaigns' && <CampaignsPage {...commonProps} />}
      {route === 'risk-analysis' && <RiskAnalysisPage {...commonProps} />}
      {route === 'alerts' && <AlertsPage {...commonProps} />}
      {route === 'track' && (
        <TrackComplaintPage
          {...commonProps}
          initialComplaintId={trackedComplaintId}
        />
      )}
      {route === 'admin' && <AdminDashboardPage {...commonProps} />}
      {route === 'assistant' && <EcoAdvisorPage {...advisorProps} />}

      {route !== 'assistant' && (
        <EcoAdvisorDrawer
          {...advisorProps}
          open={advisorDrawerOpen}
          setOpen={setAdvisorDrawerOpen}
        />
      )}
    </Layout>
  );
}
