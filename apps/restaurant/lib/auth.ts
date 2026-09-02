import { portalConfig } from './config';

export type LoginUser = {
  id: string;
  email: string;
  role: string;
  firstName?: string | null;
  lastName?: string | null;
};

export type LoginResult =
  | { ok: true; accessToken: string; user: LoginUser }
  | { ok: false; message: string };

export async function login(email: string, password: string): Promise<LoginResult> {
  try {
    const res = await fetch(`${portalConfig.apiUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });

    const body = await res.json().catch(() => null);

    if (!res.ok) {
      const message =
        body?.message ?? body?.error?.message ?? `Login failed (${res.status})`;
      return { ok: false, message };
    }

    const data = body?.data ?? body;
    if (!data?.accessToken || !data?.user) {
      return { ok: false, message: 'Unexpected response from API.' };
    }

    return {
      ok: true,
      accessToken: data.accessToken,
      user: data.user as LoginUser,
    };
  } catch {
    return {
      ok: false,
      message: 'Cannot reach API. Start the API on port 3103 and ensure the database is running.',
    };
  }
}

export const SESSION_KEY = 'qriodine_portal_session';

export function saveSession(accessToken: string, user: LoginUser) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ accessToken, user }));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export function readSession(): { accessToken: string; user: LoginUser } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as { accessToken: string; user: LoginUser };
  } catch {
    return null;
  }
}
