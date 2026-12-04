import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchSearchData } from './search.service';

const fetchMock = vi.fn();

function requestedUrl() {
  const [url] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as [string];
  return new URL(url, 'http://localhost');
}

describe('fetchSearchData', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ totalRowCount: 0, rows: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  // The API reads camelCase (pageNumber/pageSize), like every other endpoint.
  // The frontend used to send snake_case, so the server ignored paging.
  it('sends the search text and paging as q, pageNumber and pageSize', async () => {
    await fetchSearchData({ searchString: 'CH03', pageNumber: 2, pageSize: 25 });
    const url = requestedUrl();
    expect(url.pathname).toBe('/api/search');
    expect(url.searchParams.get('q')).toBe('CH03');
    expect(url.searchParams.get('pageNumber')).toBe('2');
    expect(url.searchParams.get('pageSize')).toBe('25');
  });

  it('does not send the old snake_case names', async () => {
    await fetchSearchData({ searchString: 'x' });
    const url = requestedUrl();
    expect(url.searchParams.has('page_number')).toBe(false);
    expect(url.searchParams.has('page_size')).toBe(false);
  });

  it('defaults to page 1 with 10 rows', async () => {
    await fetchSearchData({});
    const url = requestedUrl();
    expect(url.searchParams.get('pageNumber')).toBe('1');
    expect(url.searchParams.get('pageSize')).toBe('10');
  });

  it('returns the parsed response', async () => {
    await expect(fetchSearchData({ searchString: 'x' })).resolves.toEqual({ totalRowCount: 0, rows: [] });
  });

  it('throws the server message when the search fails', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: 'boom' }), { status: 500 }));
    await expect(fetchSearchData({ searchString: 'x' })).rejects.toThrow('boom');
  });
});
