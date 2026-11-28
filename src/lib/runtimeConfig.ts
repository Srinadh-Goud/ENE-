/**
 * Resolve backend HTTP API and WebSocket URLs.
 * Uses relative paths (same-origin Vite proxy or single Node server) by default,
 * and supports split static-frontend + Node-backend deployments via VITE_API_BASE_URL / VITE_WS_BASE_URL.
 */
function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim()
      : '';
  if (!base) return normalizedPath;
  return `${trimTrailingSlash(base)}${normalizedPath}`;
}

export function wsUrl(path = '/ws/live'): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const explicitWs =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_WS_BASE_URL === 'string'
      ? import.meta.env.VITE_WS_BASE_URL.trim()
      : '';
  if (explicitWs) {
    return `${trimTrailingSlash(explicitWs)}${normalizedPath}`;
  }

  const apiBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim()
      : '';
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    const converted = apiBase.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${trimTrailingSlash(converted)}${normalizedPath}`;
  }

  if (typeof window !== 'undefined' && window.location?.host) {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}${normalizedPath}`;
  }

  return `ws://127.0.0.1:3001${normalizedPath}`;
}
