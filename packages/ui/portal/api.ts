export interface PortalUser {
  id: string;
  email: string;
  role: 'SUPER_ADMIN' | 'RESTAURANT_OWNER' | 'RESTAURANT_STAFF';
  firstName: string | null;
  lastName: string | null;
}

export type PortalName = 'restaurant' | 'admin';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

const OFFLINE = 'Cannot reach QrioDine. Check the internet connection and try again.';
const ROOT = '/api/v1';

/** Sent on `window` when the API refuses a request because of the licence. */
export const LOCKED_EVENT = 'qriodine-locked';
const LOCKED_CODES = ['LICENCE_REQUIRED', 'LICENCE_ENDED'];

/**
 * Talks to the API through the app's own address. The access token lives only in memory;
 * the refresh token is an HttpOnly cookie that page scripts cannot read.
 */
export class PortalApi {
  /** Set by a platform admin who is working inside one restaurant. */
  restaurantId: string | null = null;
  /** Called when the session is over and the person must sign in again. */
  onSignedOut: () => void = () => {};
  private token: string | null = null;
  private refreshing: Promise<void> | null = null;

  constructor(private readonly portal: PortalName) {}

  get<T>(path: string): Promise<T> {
    return this.json<T>('GET', path);
  }
  post<T>(path: string, body?: object): Promise<T> {
    return this.json<T>('POST', path, body ?? {});
  }
  patch<T>(path: string, body: object): Promise<T> {
    return this.json<T>('PATCH', path, body);
  }
  put<T>(path: string, body: object): Promise<T> {
    return this.json<T>('PUT', path, body);
  }
  delete(path: string): Promise<void> {
    return this.json<void>('DELETE', path);
  }

  async upload(path: string, file: Blob): Promise<{ url: string }> {
    const response = await this.request(path, {
      method: 'POST',
      body: file,
      headers: { 'content-type': file.type },
    });
    return ((await response.json()) as { data: { url: string } }).data;
  }

  async blob(path: string): Promise<Blob> {
    return (await this.request(path)).blob();
  }

  /** A signed-in fetch. Renews the session once if the access token has run out. */
  async request(path: string, init: RequestInit = {}): Promise<Response> {
    if (!this.token) await this.refresh();
    const used = this.token;
    let response = await this.send(path, init);
    if (response.status === 401) {
      // Another request may have renewed the token while this one was on its way.
      if (this.token === used) await this.refresh();
      response = await this.send(path, init);
    }
    if (!response.ok) {
      const error = await toError(response);
      if (LOCKED_CODES.includes(error.code ?? '')) window.dispatchEvent(new Event(LOCKED_EVENT));
      throw error;
    }
    return response;
  }

  async signIn(email: string, password: string): Promise<PortalUser> {
    const response = await this.send('/auth/login', jsonBody('POST', { email, password }));
    if (!response.ok) throw await toError(response);
    const { data } = (await response.json()) as { data: { accessToken: string; user: PortalUser } };
    this.token = data.accessToken;
    return data.user;
  }

  /** Who is signed in, going by the cookie. Null when nobody is. */
  async resume(): Promise<PortalUser | null> {
    try {
      return (await this.get<{ user: PortalUser }>('/auth/me')).user;
    } catch (error) {
      if (error instanceof ApiError && [401, 403].includes(error.status)) return null;
      throw error;
    }
  }

  async signOut(): Promise<void> {
    await this.send('/auth/logout', jsonBody('POST', {}));
    this.token = null;
  }

  /** For pages where nobody is signed in yet. */
  publicGet<T>(path: string): Promise<T> {
    return this.publicJson<T>(path, { method: 'GET' });
  }
  publicPost<T = void>(path: string, body: object): Promise<T> {
    return this.publicJson<T>(path, jsonBody('POST', body));
  }

  private async publicJson<T>(path: string, init: RequestInit): Promise<T> {
    const response = await this.send(path, init);
    if (!response.ok) throw await toError(response);
    return ((await response.json()) as { data: T }).data;
  }

  private async json<T>(method: string, path: string, body?: object): Promise<T> {
    const response = await this.request(path, body ? jsonBody(method, body) : { method });
    if (response.status === 204) return undefined as T;
    return ((await response.json()) as { data: T }).data;
  }

  private async send(path: string, init: RequestInit): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('x-qriodine-portal', this.portal);
    if (this.token) headers.set('authorization', `Bearer ${this.token}`);
    if (this.restaurantId) headers.set('x-restaurant-id', this.restaurantId);
    try {
      return await fetch(ROOT + path, { ...init, headers });
    } catch (error) {
      if (init.signal?.aborted) throw error;
      throw new ApiError(OFFLINE, 0);
    }
  }

  /**
   * Each refresh token works once, and using one twice ends the session. So only one
   * refresh runs at a time, across every open tab.
   */
  private refresh(): Promise<void> {
    const renew = async () => {
      this.token = null;
      const response = await this.send('/auth/refresh', jsonBody('POST', {}));
      if (response.ok) {
        this.token = ((await response.json()) as { data: { accessToken: string } }).data.accessToken;
        return;
      }
      const error = await toError(response);
      if (response.status === 401 || response.status === 403) this.onSignedOut();
      throw error;
    };
    const renewAlone = async (): Promise<void> => {
      // Browsers offer locks on https and localhost only.
      if (!navigator.locks) return renew();
      await navigator.locks.request(`qriodine-${this.portal}-refresh`, renew);
    };
    this.refreshing ??= renewAlone().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }
}

const jsonBody = (method: string, body: object): RequestInit => ({
  method,
  body: JSON.stringify(body),
  headers: { 'content-type': 'application/json' },
});

async function toError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as {
    error?: { code?: string; message?: string; details?: unknown };
  } | null;
  if (!body?.error) return new ApiError(OFFLINE, response.status);
  const { code, message, details } = body.error;
  return new ApiError(firstDetail(details) ?? message ?? OFFLINE, response.status, code);
}

/** Form mistakes come as a list; the first one is the most useful thing to show. */
function firstDetail(details: unknown): string | null {
  const first: unknown = Array.isArray(details) ? details[0] : null;
  if (typeof first === 'string') return first;
  if (first && typeof first === 'object' && 'message' in first) return String(first.message);
  return null;
}
