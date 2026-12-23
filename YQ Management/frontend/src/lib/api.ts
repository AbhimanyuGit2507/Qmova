import type { NextRouter } from 'next/router';
import { checkConnection, reportReachable, reportUnreachable } from './offline/connection.ts';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public path?: string,
    public details?: AnyFixMe,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let router: NextRouter | null = null;
let redirecting = false;
let inMemoryToken: string | null = null;
let kioskToken: string | null = null;

export function setApiRouter(r: NextRouter) {
  router = r;
}

/**
 * AuthStorage: Uses secure in-memory storage to prevent XSS token exposure.
 * The primary authentication mechanism is the browser's HttpOnly cookie.
 * LocalStorage token caching has been deprecated and purged to neutralize XSS credential theft.
 * Dedicated kiosk tokens are scoped separately to prevent tablet kiosk sessions from hijacking Admin JWTs.
 */
export const AuthStorage = {
  set: (token: string) => {
    inMemoryToken = token || null;
    if (typeof window !== 'undefined') {
      // Purge any lingering tokens from localStorage to eliminate XSS surface
      try {
        localStorage.removeItem('qmover_auth_token');
        localStorage.removeItem('token');
      } catch (e) {}
    }
  },
  get: (): string | null => {
    return inMemoryToken;
  },
  setKioskToken: (token: string | null) => {
    kioskToken = token || null;
  },
  getKioskToken: (): string | null => {
    return kioskToken;
  },
  clear: () => {
    inMemoryToken = null;
    kioskToken = null;
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('qmover_auth_token');
        localStorage.removeItem('token');
        sessionStorage.removeItem('qmover_auth_token');
        document.cookie =
          'token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
      } catch (e) {}
    }
  },
};

function getCookieToken(): string | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const match = document.cookie.match(/(?:^|; )token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1000;

async function fetchWithRetry(
  endpoint: string,
  options: RequestInit,
  attempt: number = 0,
): Promise<Response> {
  const method = (options.method || 'GET').toUpperCase();
  const isIdempotent = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';

  try {
    const response = await fetch(`${endpoint}`, {
      ...options,
      signal: options.signal,
    });
    return response;
  } catch (error: unknown) {
    if (
      isIdempotent &&
      !options.signal?.aborted &&
      attempt < MAX_RETRIES &&
      (typeof navigator === 'undefined' || navigator.onLine !== false) &&
      (
        (error instanceof Error && error.message === 'Failed to fetch') ||
        (error instanceof TypeError)
      )
    ) {
      await new Promise((resolve) =>
        setTimeout(resolve, RETRY_DELAY_MS * Math.pow(2, attempt)),
      );
      return fetchWithRetry(endpoint, options, attempt + 1);
    }
    throw error;
  }
}

export function getBackendUrl(): string {
  try {
    if (typeof window !== 'undefined') {
      const { hostname, protocol } = window.location;

      // Local development
      if (hostname.includes('localhost') || hostname.includes('127.0.0.1')) {
        return `${protocol}//localhost:3000`;
      }

      // Production base domain matching:
      // API traffic must ALWAYS route to api.<baseDomain>, never api.<tenantSubdomain>.<baseDomain>
      if (hostname.endsWith('qmova.yqbuddy.com')) {
        return `${protocol}//api.qmova.yqbuddy.com`;
      }
      if (hostname.endsWith('qmova.com')) {
        return `${protocol}//api.qmova.com`;
      }

      if (
        process.env.NEXT_PUBLIC_API_URL &&
        !process.env.NEXT_PUBLIC_API_URL.includes('localhost') &&
        !process.env.NEXT_PUBLIC_API_URL.includes('127.0.0.1')
      ) {
        return process.env.NEXT_PUBLIC_API_URL;
      }

      if (process.env.NEXT_PUBLIC_DOMAIN_BASE) {
        const cleanBase = process.env.NEXT_PUBLIC_DOMAIN_BASE
          .replace(/^https?:\/\//, '')
          .split('/')[0]
          .split(':')[0];
        return `${protocol}//api.${cleanBase}`;
      }

      const parts = hostname.split('.');
      if (parts.length >= 3) {
        const base = parts.slice(1).join('.');
        return `${protocol}//api.${base}`;
      }
      return `${protocol}//api.${hostname}`;
    }

    // Server-side rendering (SSR) fallback
    if (process.env.BACKEND_INTERNAL_URL) {
      return process.env.BACKEND_INTERNAL_URL;
    }
    if (
      process.env.NEXT_PUBLIC_API_URL &&
      !process.env.NEXT_PUBLIC_API_URL.includes('localhost')
    ) {
      return process.env.NEXT_PUBLIC_API_URL;
    }
    if (process.env.NEXT_PUBLIC_BACKEND_URL) {
      return process.env.NEXT_PUBLIC_BACKEND_URL;
    }
    if (process.env.NEXT_PUBLIC_DOMAIN_BASE) {
      const cleanBase = process.env.NEXT_PUBLIC_DOMAIN_BASE
        .replace(/^https?:\/\//, '')
        .split('/')[0]
        .split(':')[0];
      return `https://api.${cleanBase}`;
    }
  } catch (e) {
    // fallback
  }
  return 'https://api.qmova.yqbuddy.com';
}

/** `expectedStatuses` are answers the caller handles: they are not logged as errors. */
export type ApiRequestInit = RequestInit & { expectedStatuses?: number[] };

export const fetchApi = async <T = AnyFixMe>(endpoint: string, options: ApiRequestInit = {}): Promise<T | null> => {
  const baseUrl = getBackendUrl();

  const headers = new Headers(options.headers || {});
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (
    !headers.has('Content-Type') &&
    options.body instanceof URLSearchParams === false &&
    !(options.body instanceof FormData)
  ) {
    headers.set('Content-Type', 'application/json');
  }
  // For kiosk routes (/staff-desk/*), prioritize kiosk-scoped token to protect authenticated user sessions
  const isKioskRoute =
    typeof window !== 'undefined' &&
    window.location.pathname.startsWith('/staff-desk');

  const token = isKioskRoute
    ? (AuthStorage.getKioskToken() || AuthStorage.get() || getCookieToken())
    : (AuthStorage.get() || getCookieToken());

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const requestId = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15);
  if (!headers.has('x-request-id')) {
    headers.set('x-request-id', requestId);
  }

  const controller = new AbortController();
  const callerSignal = options.signal;
  let abortedByCaller = false;
  const onCallerAbort = () => {
    abortedByCaller = true;
    controller.abort(callerSignal?.reason);
  };
  if (callerSignal) {
    if (callerSignal.aborted) {
      onCallerAbort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetchWithRetry(`${baseUrl}${endpoint}`, {
      ...options,
      headers,
      credentials: 'include',
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    callerSignal?.removeEventListener('abort', onCallerAbort);
    if ([502, 503, 504].includes(response.status)) reportUnreachable();
    else reportReachable();

    if (!response.ok) {
      let errorMessage = 'An error occurred';
      let errorDetails = null;
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorMessage;
        errorDetails = errorData;
      } catch (e) {
        errorMessage = response.statusText;
      }
      if (response.status === 401) {
        console.warn(`[API Auth Error] [${requestId}] ${options.method || 'GET'} ${endpoint} → 401 Unauthorized`);
        if (router && !redirecting) {
          const currentPath = router.asPath || router.pathname || '';
          const isProtectedRoute = 
            currentPath.startsWith('/dashboard') || 
            currentPath.startsWith('/super-admin') || 
            currentPath.startsWith('/onboarding') ||
            router.pathname?.startsWith('/dashboard') || 
            router.pathname?.startsWith('/super-admin') || 
            router.pathname?.startsWith('/onboarding');

          if (isProtectedRoute) {
            redirecting = true;
            router.push('/login');
            setTimeout(() => { redirecting = false; }, 3000);
          }
        }
      } else if (response.status === 502 || response.status === 503 || response.status === 504) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('api-maintenance'));
        }
        console.error(`[API Error] [${requestId}] ${options.method || 'GET'} ${endpoint} → ${response.status}: Services Unavailable (Maintenance)`);
      } else if (!options.expectedStatuses?.includes(response.status)) {
        console.error(`[API Error] [${requestId}] ${options.method || 'GET'} ${endpoint} → ${response.status}: ${errorMessage}`, errorDetails);
      }
      throw new ApiError(response.status, errorMessage, endpoint, errorDetails);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('api-recovered'));
    }

    if (response.status === 204 || response.headers.get('content-length') === '0') {
      return null;
    }

    const text = await response.text();
    return text ? JSON.parse(text) : null;
  } catch (error: AnyFixMe) {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener('abort', onCallerAbort);
    if (error.name === 'AbortError') {
      if (abortedByCaller) {
        throw error;
      }
      console.warn(`[API Timeout] [${requestId}] ${options.method || 'GET'} ${endpoint} → Request timed out after 30s`);
      // One slow endpoint is not an outage: ask the server itself.
      void checkConnection(`${baseUrl}/health`);
      throw new ApiError(408, 'Request timed out. Please try again.', endpoint);
    }
    if (error instanceof ApiError) {
      throw error;
    }
    reportUnreachable();
    if (!navigator.onLine) {
      console.warn(`[API Offline] [${requestId}] ${options.method || 'GET'} ${endpoint} → Device is offline`);
      throw new ApiError(0, 'You are offline. Please check your internet connection.', endpoint);
    }
    console.warn(`[API Network Error] [${requestId}] ${options.method || 'GET'} ${endpoint} → ${error.message}`);
    throw new ApiError(0, error.message || 'Network error', endpoint);
  }
};

export async function fetchSa<T>(endpoint: string, fallback: T): Promise<T> {
  const data = await fetchApi<T>(endpoint);
  return (data ?? fallback) as T;
}

export async function streamSsePost<TEvent = Record<string, unknown>>(
  endpoint: string,
  body: unknown,
  onEvent: (event: TEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const baseUrl = getBackendUrl();
  const headers = new Headers({
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  });
  const isKioskRoute =
    typeof window !== 'undefined' &&
    window.location.pathname.startsWith('/staff-desk');
  const token = isKioskRoute
    ? AuthStorage.getKioskToken() || AuthStorage.get() || getCookieToken()
    : AuthStorage.get() || getCookieToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let msg = `Request failed (${res.status})`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.message) msg = String(parsed.message);
    } catch {
      if (errText) msg = errText;
    }
    throw new ApiError(res.status, msg, endpoint);
  }

  if (!res.body) {
    throw new ApiError(500, 'Streaming response body unavailable', endpoint);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const block of events) {
      for (const rawLine of block.split('\n')) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const json = line.slice(5).trim();
        if (!json) continue;
        try {
          onEvent(JSON.parse(json) as TEvent);
        } catch {
          // Ignore malformed partial frame
        }
      }
    }
  }
}