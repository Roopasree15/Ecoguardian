import type { AuthUser, PageRoute } from './types';

let memoryToken: string | null = null;

export function getAuthToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    return sessionStorage.getItem('ecoguardian_jwt');
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  memoryToken = token;
  try {
    if (token) {
      sessionStorage.setItem('ecoguardian_jwt', token);
    } else {
      sessionStorage.removeItem('ecoguardian_jwt');
    }
  } catch {
    // Ignore restricted storage contexts
  }
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(endpoint, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export async function uploadPhotograph(file: File): Promise<{
  url: string;
  storageProvider: string;
  sizeBytes: number;
  mimeType: string;
}> {
  const form = new FormData();
  form.append('image', file);
  const data = await apiRequest<{ image: any }>('/api/upload', {
    method: 'POST',
    body: form,
  });
  return data.image;
}

export function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read media buffer.'));
    reader.readAsDataURL(file);
  });
}

export function resolveInitialRoute(): PageRoute {
  const pathname = window.location.pathname.toLowerCase();
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();

  const mapPath: Record<string, PageRoute> = {
    '/index.html': 'home',
    '/about.html': 'about',
    '/portal.html': 'portal',
    '/login.html': 'login',
    '/report.html': 'report',
    '/ai-detection.html': 'ai-detection',
    '/map.html': 'map',
    '/dashboard.html': 'dashboard',
    '/risk-analysis.html': 'risk-analysis',
    '/zone-scorecard.html': 'zone-scorecard',
    '/campaigns.html': 'campaigns',
    '/alerts.html': 'alerts',
    '/track.html': 'track',
    '/admin.html': 'admin',
    '/assistant.html': 'assistant',
  };

  if (mapPath[pathname]) return mapPath[pathname];

  const validRoutes: PageRoute[] = [
    'home',
    'about',
    'portal',
    'login',
    'report',
    'ai-detection',
    'map',
    'dashboard',
    'risk-analysis',
    'zone-scorecard',
    'campaigns',
    'alerts',
    'track',
    'admin',
    'assistant',
  ];
  const baseHash = hash.split('?')[0] as PageRoute;
  if (validRoutes.includes(baseHash)) return baseHash;

  return 'home';
}

export function formatOriginLabel(origin?: string): string {
  if (origin === 'citizen_reported') return 'Citizen-Reported Observation';
  if (origin === 'sensor_reading') return 'Environmental Station Sensor';
  if (origin === 'field_observation') return 'Field Officer Measurement';
  if (origin === 'admin_issued') return 'Official Administrative Advisory';
  if (origin === 'demonstration') return 'Demonstration Baseline Record';
  return 'Verified Registry Entry';
}

export type NavigateFn = (route: PageRoute, paramComplaintId?: string) => void;

export interface PageCommonProps {
  user: AuthUser | null;
  onNavigate: NavigateFn;
  onAuthChange?: (user: AuthUser | null, token: string | null) => void;
}
