import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchGroup } from './browse.service';

const fetchMock = vi.fn();

function respondWith(rows: unknown, status = 200) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(rows), { status }));
}

describe('fetchGroup', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('requests /api/<type>', async () => {
    respondWith([]);
    await fetchGroup('regions');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/regions');
  });

  it('normalizes regions to {id, name}', async () => {
    respondWith([{ regionId: 1, regionName: 'Midwest' }]);
    await expect(fetchGroup('regions')).resolves.toEqual([{ id: 1, name: 'Midwest' }]);
  });

  it('normalizes l4Markets and keeps the region as parentId', async () => {
    respondWith([{ l4MarketId: 10, l4MarketName: 'Chicago', regionId: 1 }]);
    await expect(fetchGroup('l4Markets')).resolves.toEqual([{ id: 10, name: 'Chicago', parentId: 1 }]);
  });

  it('normalizes l5Markets and keeps the l4 market as parentId', async () => {
    respondWith([{ l5MarketId: 100, l5MarketName: 'North', l4MarketId: 10 }]);
    await expect(fetchGroup('l5Markets')).resolves.toEqual([{ id: 100, name: 'North', parentId: 10 }]);
  });

  it('normalizes orgClusters and keeps the l5 market as parentId', async () => {
    respondWith([{ orgClusterId: 1000, orgClusterName: 'Cluster 1', l5MarketId: 100 }]);
    await expect(fetchGroup('orgClusters')).resolves.toEqual([{ id: 1000, name: 'Cluster 1', parentId: 100 }]);
  });

  it('returns rows unchanged for an unknown type', async () => {
    const rows = [{ id: 1, name: 'x' }];
    respondWith(rows);
    await expect(fetchGroup('something')).resolves.toEqual(rows);
  });

  it('throws the server message when the request fails', async () => {
    respondWith({ message: 'boom' }, 500);
    await expect(fetchGroup('regions')).rejects.toThrow('boom');
  });
});
