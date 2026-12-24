import type { GramaVaniRole } from '../types/gramavani';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
  requiredRoles?: GramaVaniRole[];
}

interface CachedRoleSession {
  token: string;
  role: GramaVaniRole;
  exp: number;
}

// Strict in-memory cache of server-signed HMAC-SHA256 bearer tokens (never stored in localStorage/sessionStorage)
const roleTokenCache = new Map<GramaVaniRole, CachedRoleSession>();

/**
 * Fetches (or returns cached) server-signed HMAC-SHA256 Bearer session token for the selected role.
 */
export async function ensureRoleSessionToken(role: GramaVaniRole): Promise<string | null> {
  const cached = roleTokenCache.get(role);
  // Refresh 60 seconds before expiry
  if (cached && cached.exp - 60_000 > Date.now()) {
    return cached.token;
  }

  try {
    const res = await fetch('/api/auth/role-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      token?: string;
      role?: GramaVaniRole;
      exp?: number;
    };
    if (!json.token || !json.exp) return null;
    roleTokenCache.set(role, {
      token: json.token,
      role: json.role || role,
      exp: json.exp,
    });
    return json.token;
  } catch {
    return null;
  }
}

export function clearRoleSessionCache(): void {
  roleTokenCache.clear();
}

export async function apiFetch<T = unknown>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH';
    body?: unknown;
    role: GramaVaniRole;
  }
): Promise<ApiResult<T>> {
  const token = await ensureRoleSessionToken(options.role);
  const headers: Record<string, string> = {};

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    let res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    // If token expired or server restarted with a rotated secret, clear cache & retry once
    if (res.status === 401 && url !== '/api/auth/role-session') {
      roleTokenCache.delete(options.role);
      const freshToken = await ensureRoleSessionToken(options.role);
      if (freshToken) {
        headers['Authorization'] = `Bearer ${freshToken}`;
        res = await fetch(url, {
          method: options.method || 'GET',
          headers,
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        });
      }
    }

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: json as T | null,
        error:
          (json && typeof json.error === 'string' && json.error) ||
          `Request failed with status ${res.status}`,
        requiredRoles:
          json && Array.isArray(json.required_roles)
            ? (json.required_roles as GramaVaniRole[])
            : undefined,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: json as T,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Network error reaching GramaVani server',
    };
  }
}
