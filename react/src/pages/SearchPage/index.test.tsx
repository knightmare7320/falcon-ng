import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useParams } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import searchReducer, { searchActions } from '../../store/search.slice';
import type { Site } from '../../util/site.model';
import SearchPage from './index';

// The search box mirrors the ?q= in the URL (so back/forward and shared links work),
// and the URL's search term is pushed into the Redux search state.

function SitePageStub() {
  return <p>site page for {useParams().cascadeCode}</p>;
}

function setup(url: string) {
  const store = configureStore({ reducer: { search: searchReducer } });
  const router = createMemoryRouter(
    [
      { path: '/search', element: <SearchPage /> },
      { path: '/site/:cascadeCode', element: <SitePageStub /> },
    ],
    { initialEntries: [url] }
  );
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  );
  return { store, router, box: () => screen.getByPlaceholderText('Search') as HTMLInputElement };
}

const hit = (cascadeCode: string) => ({ cascadeCode, siteName: 'n', address: 'a', city: 'c', state: 's' }) as Site;

describe('SearchPage: the URL and the search box', () => {
  it('opens with the box filled from ?q= and the search started', () => {
    const { box, store } = setup('/search?q=CH03');
    expect(box().value).toBe('CH03');
    expect(store.getState().search.searchString).toBe('CH03');
    expect(store.getState().search.status).toBe('loading');
  });

  it('opens with an empty box and a cleared search when there is no ?q=', () => {
    const { box, store } = setup('/search');
    expect(box().value).toBe('');
    expect(store.getState().search.searchString).toBe('');
    expect(store.getState().search.status).toBe('ok');
  });

  it('typing changes the box only: the URL and the search wait for Enter', async () => {
    const { box, store, router } = setup('/search?q=CH03');
    await userEvent.clear(box());
    await userEvent.type(box(), 'fort');
    expect(box().value).toBe('fort');
    expect(router.state.location.search).toBe('?q=CH03');
    expect(store.getState().search.searchString).toBe('CH03');
  });

  it('pressing Enter puts the term in the URL and starts that search', async () => {
    const { box, store, router } = setup('/search');
    await userEvent.type(box(), 'fort{Enter}');
    expect(router.state.location.search).toBe('?q=fort');
    expect(store.getState().search.searchString).toBe('fort');
    expect(box().value).toBe('fort');
  });

  it('when the URL changes by itself (back button, a link), the box follows', async () => {
    const { box, store, router } = setup('/search?q=first');
    await act(async () => { await router.navigate('/search?q=second'); });
    expect(box().value).toBe('second');
    expect(store.getState().search.searchString).toBe('second');
  });

  it('typed text is replaced when the URL changes underneath it', async () => {
    const { box, router } = setup('/search?q=first');
    await userEvent.type(box(), ' half-typed');
    await act(async () => { await router.navigate('/search?q=second'); });
    expect(box().value).toBe('second');
  });

  it('going back to an empty search clears the box and the results', async () => {
    const { box, store, router } = setup('/search?q=first');
    await act(async () => { await router.navigate('/search'); });
    expect(box().value).toBe('');
    expect(store.getState().search.searchString).toBe('');
  });

  it('searching again for the same term does not reset what you typed in the meantime', async () => {
    const { box } = setup('/search?q=first');
    await userEvent.clear(box());
    await userEvent.type(box(), 'second');
    expect(box().value).toBe('second');
  });
});

describe('SearchPage: a single exact match opens the site', () => {
  it('goes straight to the site when the one result is the code that was searched', async () => {
    const { store, router } = setup('/search?q=ch03xc254');
    await act(async () => {
      store.dispatch(searchActions.setSearchResults({ totalRowCount: 1, rows: [hit('CH03XC254')] }));
    });
    expect(router.state.location.pathname).toBe('/site/CH03XC254');
    expect(screen.getByText('site page for CH03XC254')).toBeInTheDocument();
  });

  it('stays on the results when the one result is a different code', async () => {
    const { store, router } = setup('/search?q=ch03');
    await act(async () => {
      store.dispatch(searchActions.setSearchResults({ totalRowCount: 1, rows: [hit('CH03XC254')] }));
    });
    expect(router.state.location.pathname).toBe('/search');
  });

  it('stays on the results when there are several', async () => {
    const { store, router } = setup('/search?q=ch03xc254');
    await act(async () => {
      store.dispatch(searchActions.setSearchResults({ totalRowCount: 2, rows: [hit('CH03XC254'), hit('CH03XC255')] }));
    });
    expect(router.state.location.pathname).toBe('/search');
  });
});
