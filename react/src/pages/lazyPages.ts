import { lazy } from 'react';

// Pages that load on demand (their own download, with the heavy map and table code).
// They live here, not in AppRouter.tsx, so that file only exports the router: Vite's
// Fast Refresh needs a file to export either components or other things, not both.
export const BrowsePage = lazy(() => import('./BrowsePage'));
export const MapPage = lazy(() => import('./MapPage'));
export const SitePage = lazy(() => import('./SitePage'));
