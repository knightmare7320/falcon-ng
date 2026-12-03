import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, UNAUTHORIZED_EVENT } from './api';

const fetchMock = vi.fn();

function logIn(msFromNow = 60_000) {
  localStorage.setItem('token', 'tok123');
  localStorage.setItem('expiration', new Date(Date.now() + msFromNow).toISOString());
}

function lastRequest() {
  const calls = fetchMock.mock.calls;
  const [url, init] = calls[calls.length - 1] as [string, RequestInit];
  return { url, init, headers: new Headers(init.headers) };
}

describe('apiFetch', () => {
  let unauthorizedEvents = 0;
  const onUnauthorized = () => { unauthorizedEvents++; };

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    unauthorizedEvents = 0;
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  });

  afterEach(() => {
    window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    vi.unstubAllGlobals();
  });

  it('sends no Authorization header when anonymous', async () => {
    await apiFetch('/api/regions');
    expect(lastRequest().headers.get('Authorization')).toBeNull();
  });

  it('sends the Bearer token when logged in', async () => {
    logIn();
    await apiFetch('/api/regions');
    expect(lastRequest().headers.get('Authorization')).toBe('Bearer tok123');
  });

  it('passes the url and other request options through', async () => {
    logIn();
    await apiFetch('/api/site/1', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const { url, init, headers } = lastRequest();
    expect(url).toBe('/api/site/1');
    expect(init.method).toBe('PUT');
    expect(init.body).toBe('{}');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('Authorization')).toBe('Bearer tok123');
  });

  it('does not overwrite an Authorization header the caller set', async () => {
    logIn();
    await apiFetch('/api/x', { headers: { Authorization: 'Bearer custom' } });
    expect(lastRequest().headers.get('Authorization')).toBe('Bearer custom');
  });

  it('does not send an expired token, and clears it from storage', async () => {
    logIn(-1000);
    await apiFetch('/api/x');
    expect(lastRequest().headers.get('Authorization')).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('fires the unauthorized event on a 401 after a token was sent, and still returns the response', async () => {
    logIn();
    fetchMock.mockImplementation(async () => new Response(null, { status: 401 }));
    const response = await apiFetch('/api/x');
    expect(unauthorizedEvents).toBe(1);
    expect(response.status).toBe(401);
  });

  it('does not fire the event on a 401 when no token was sent', async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 401 }));
    await apiFetch('/api/x');
    expect(unauthorizedEvents).toBe(0);
  });

  it('does not fire the event on other errors', async () => {
    logIn();
    fetchMock.mockImplementation(async () => new Response(null, { status: 500 }));
    await apiFetch('/api/x');
    expect(unauthorizedEvents).toBe(0);
  });
});
