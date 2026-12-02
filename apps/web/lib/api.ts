export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export const TOKEN_KEY = 'campagent.token';

export function apiOrigin(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:3001').replace(/\/$/, '');
}

export function apiUrl(path: string): string {
  return `${apiOrigin()}${path}`;
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('://')) {
    return '/eventos';
  }
  return value;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  let res: Response;
  try {
    res = await fetch(apiUrl(path), { ...init, headers, cache: 'no-store' });
  } catch {
    throw new ApiError(apiDownMessage(), 0);
  }
  const text = await res.text();
  let data: { message?: string | string[] } | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as { message?: string | string[] };
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const raw = data?.message;
    const message = Array.isArray(raw) ? raw.join('. ') : raw || 'Error inesperado';
    if (res.status === 401 && !path.startsWith('/auth/')) {
      clearToken();
      if (typeof window !== 'undefined') {
        const returnTo = window.location.pathname + window.location.search;
        window.location.assign(`/?returnTo=${encodeURIComponent(returnTo)}`);
      }
    }
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export function apiDownMessage(): string {
  return `No hay conexión con la API (${apiOrigin()}). La página cargó, pero Nest no está escuchando. En la terminal de pnpm dev tiene que aparecer "[campagent api] escuchando". Si no está: docker compose ps, y un .env en la raíz (cp .env.example .env).`;
}

export async function apiBlob(path: string): Promise<Blob> {
  const headers = new Headers();
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let res: Response;
  try {
    res = await fetch(apiUrl(path), { headers });
  } catch {
    throw new ApiError(apiDownMessage(), 0);
  }
  if (!res.ok) throw new ApiError('No se pudo abrir el comprobante', res.status);
  return res.blob();
}
