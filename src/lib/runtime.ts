const STORAGE_SERVER_URL = 'mark_lviii_server_url_v1';

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
  } catch {
    return '';
  }
}

export function getBackendBaseUrl(): string {
  try {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_SERVER_URL) : '';
    if (stored) {
      const normalized = normalizeServerUrl(stored);
      if (normalized) return normalized;
    }
  } catch {
    // ignore storage access issues
  }
  const envUrl =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env !== 'undefined' &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? normalizeServerUrl(import.meta.env.VITE_API_BASE_URL)
      : '';
  return envUrl;
}

export function setBackendBaseUrl(rawUrl: string): string {
  const normalized = normalizeServerUrl(rawUrl);
  try {
    if (typeof localStorage !== 'undefined') {
      if (normalized) {
        localStorage.setItem(STORAGE_SERVER_URL, normalized);
      } else {
        localStorage.removeItem(STORAGE_SERVER_URL);
      }
    }
  } catch {
    // ignore storage access issues
  }
  return normalized;
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getBackendBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function wsUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getBackendBaseUrl();
  if (base) {
    const wsBase = base.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
    return `${wsBase}${normalizedPath}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${normalizedPath}`;
}

export function isPackagedAppEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  if (proto === 'file:' || proto === 'capacitor:' || proto === 'ionic:') return true;
  const ua = navigator.userAgent || '';
  if (/; wv\)/i.test(ua)) return true;
  if (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  ) {
    return true;
  }
  return false;
}

export async function copyTextSafe(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy textarea copy
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
