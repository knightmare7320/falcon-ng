import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkAuthLoader, fetchLogin, getAuthToken } from './auth.service';

function storeSession(msFromNow: number) {
  localStorage.setItem('userId', '3');
  localStorage.setItem('fullName', 'Brian Knight');
  localStorage.setItem('token', 'tok123');
  localStorage.setItem('expiration', new Date(Date.now() + msFromNow).toISOString());
}

describe('getAuthToken', () => {
  it('returns null when nobody is logged in', () => {
    expect(getAuthToken()).toBeNull();
  });

  it('returns the token while it is still valid', () => {
    storeSession(60_000);
    expect(getAuthToken()).toBe('tok123');
  });

  it('returns null for an expired token and clears the stored session', () => {
    storeSession(-1000);
    expect(getAuthToken()).toBeNull();
    for (const key of ['userId', 'fullName', 'token', 'expiration']) {
      expect(localStorage.getItem(key)).toBeNull();
    }
  });
});

describe('checkAuthLoader', () => {
  it('redirects to /login when there is no session', () => {
    const result = checkAuthLoader() as Response;
    expect(result).not.toBeNull();
    expect(result.status).toBe(302);
    expect(result.headers.get('Location')).toBe('/login');
  });

  it('redirects to /login when the session has expired', () => {
    storeSession(-1000);
    expect((checkAuthLoader() as Response).headers.get('Location')).toBe('/login');
  });

  it('lets a valid session through', () => {
    storeSession(60_000);
    expect(checkAuthLoader()).toBeNull();
  });
});

describe('fetchLogin', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('posts the credentials as JSON and returns the parsed response', async () => {
    const body = { userId: '3', fullName: 'Brian Knight', token: 'abc' };
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));

    await expect(fetchLogin('test@test.com', 'pw')).resolves.toEqual(body);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/auth/login');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ username: 'test@test.com', password: 'pw' });
  });

  it('never sends a stored token with the login request', async () => {
    storeSession(60_000);
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    await fetchLogin('a@b.com', 'pw');
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
  });

  it('throws the server message on a failed login', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: 'Invalid login.' }), { status: 401 }));
    await expect(fetchLogin('a@b.com', 'bad')).rejects.toThrow('Invalid login.');
  });

  it('falls back to a generic message when the server gives none', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 500 }));
    await expect(fetchLogin('a@b.com', 'bad')).rejects.toThrow('There has been an error.');
  });
});
