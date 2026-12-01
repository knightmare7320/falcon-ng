import { getAuthToken } from './auth.service';

/** Fired when the API rejects a token we sent (expired, revoked, bad secret). */
export const UNAUTHORIZED_EVENT = 'falcon:unauthorized';

/**
 * fetch() for calls to our own API. Sends "Authorization: Bearer <token>"
 * when a valid token is stored, and nothing when the user is anonymous, so
 * public routes keep working and any route can be tightened server-side
 * without further frontend changes.
 *
 * Do not use for login or for other services (e.g. /pictures).
 */
export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(input, { ...init, headers });

  // A 401 with no token just means "this route needs login"; callers show
  // their own error. A 401 after we sent a token means the token is no
  // longer good, so the session must end.
  if (response.status === 401 && token) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  return response;
}
