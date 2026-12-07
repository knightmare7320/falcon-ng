import { describe, expect, it } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { AppRouter } from './AppRouter';

// The shape of the route table. Which pages exist, and which need a login (the loader on
// /settings and /admin), are decisions worth noticing when they change.

const root = AppRouter.routes[0] as RouteObject;
const children = root.children as RouteObject[];
const child = (path: string) => children.find((r) => r.path === path);

describe('AppRouter', () => {
  it('has one root layout whose children are the pages', () => {
    expect(AppRouter.routes).toHaveLength(1);
    expect(root.path).toBe('/');
    expect(children.map((r) => r.path ?? '(index)')).toEqual([
      '(index)', 'browse', 'site/:cascadeCode/:tabName?', 'map', 'search', 'reports', 'settings', 'admin', 'login',
    ]);
  });

  it('browse has a page for the national view and one for each level of the hierarchy', () => {
    const browse = child('browse')!.children as RouteObject[];
    expect(browse.map((r) => r.path)).toEqual(['', 'region/:id', 'l4Market/:id', 'l5Market/:id', 'orgCluster/:id']);
  });

  it('only settings and admin require a login', () => {
    const guarded = children.filter((r) => typeof r.loader === 'function').map((r) => r.path);
    expect(guarded).toEqual(['settings', 'admin']);
  });

  it('browsing, searching, maps and site pages are public', () => {
    for (const path of ['browse', 'site/:cascadeCode/:tabName?', 'map', 'search', 'reports', 'login']) {
      expect(child(path)!.loader, path).toBeUndefined();
    }
  });

  it('the login guard sends an anonymous visitor to /login', async () => {
    const guard = child('settings')!.loader as () => Response | null;
    const result = guard() as Response;
    expect(result.status).toBe(302);
    expect(result.headers.get('Location')).toBe('/login');
  });
});
