import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Profiler } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore, type Middleware, type UnknownAction } from '@reduxjs/toolkit';
import siteReducer, { siteActions } from '../../store/site.slice';
import uiReducer from '../../store/ui.slice';
import type { Site } from '../../util/site.model';
import EditSiteDialog from './EditSite';

// The edit dialog keeps its own copy of the stored site while you edit it. The copy is
// replaced when a different site is loaded, and thrown away on Cancel.

const siteA = { siteId: 1, cascadeCode: 'AAA', siteName: 'Alpha', address: '1 First St', city: 'Chicago', state: 'IL' } as Site;
const siteB = { siteId: 2, cascadeCode: 'BBB', siteName: 'Bravo', address: '2 Second St', city: 'Dallas', state: 'TX' } as Site;

function setup() {
  const actions: UnknownAction[] = [];
  const recorder: Middleware = () => (next) => (action) => { actions.push(action as UnknownAction); return next(action); };
  const store = configureStore({
    reducer: { site: siteReducer, ui: uiReducer },
    middleware: (getDefault) => getDefault().concat(recorder),
  });
  store.dispatch(siteActions.setSiteData(siteA));
  let commits = 0;
  render(
    <Provider store={store}>
      <Profiler id="edit" onRender={() => { commits++; }}>
        <EditSiteDialog openFg={true} />
      </Profiler>
    </Provider>
  );
  const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
  return { store, actions, field, commits: () => commits };
}

describe('EditSite', () => {
  beforeEach(() => {
    // The dialog renders into <div id="modal"> (see index.html), and jsdom has no <dialog> methods.
    document.body.insertAdjacentHTML('beforeend', '<div id="modal"></div>');
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  });
  afterEach(() => { document.getElementById('modal')?.remove(); });

  it('shows the stored site in the form', () => {
    const { field } = setup();
    expect(field('Site Name').value).toBe('Alpha');
    expect(field('Address').value).toBe('1 First St');
    expect(field('City').value).toBe('Chicago');
    expect(screen.getByText('Edit Site AAA')).toBeInTheDocument();
  });

  it('typing edits the form and leaves the stored site alone', async () => {
    const { field, store } = setup();
    await userEvent.clear(field('Site Name'));
    await userEvent.type(field('Site Name'), 'Edited');
    expect(field('Site Name').value).toBe('Edited');
    expect(store.getState().site.site.siteName).toBe('Alpha');
  });

  it('loading a different site replaces the form, discarding edits', async () => {
    const { field, store } = setup();
    await userEvent.clear(field('Site Name'));
    await userEvent.type(field('Site Name'), 'Edited');
    await act(async () => { store.dispatch(siteActions.setSiteData(siteB)); });
    expect(field('Site Name').value).toBe('Bravo');
    expect(field('City').value).toBe('Dallas');
    expect(screen.getByText('Edit Site BBB')).toBeInTheDocument();
  });

  // Copying the stored site into the form from an effect makes React render twice for every
  // change (once with the new site and the old form, then again with the form updated).
  it('a different site is one render, not two', async () => {
    const { store, commits } = setup();
    const before = commits();
    await act(async () => { store.dispatch(siteActions.setSiteData(siteB)); });
    expect(commits() - before).toBe(1);
  });

  it('Cancel discards the edits and closes the dialog', async () => {
    const { field, store } = setup();
    await act(async () => { store.dispatch(siteActions.openEditSite()); });
    await userEvent.clear(field('Site Name'));
    await userEvent.type(field('Site Name'), 'Edited');
    await userEvent.click(screen.getByText('Cancel'));
    expect(field('Site Name').value).toBe('Alpha');
    expect(store.getState().site.editSiteOpenFg).toBe(false);
  });

  it('Save sends the edited values', async () => {
    const { field, actions } = setup();
    await userEvent.clear(field('Site Name'));
    await userEvent.type(field('Site Name'), 'Edited');
    await userEvent.click(screen.getByText('Save'));
    const save = actions.find((a) => a.type === 'site/saveEditSite') as UnknownAction & { payload: Site };
    expect(save.payload.siteName).toBe('Edited');
    expect(save.payload.cascadeCode).toBe('AAA');
  });

  it('asks for the lookup lists once when it opens', () => {
    const { actions } = setup();
    const fetches = actions.filter((a) => /^ui\/fetch/.test(a.type)).map((a) => a.type);
    expect(fetches).toEqual(['ui/fetchSiteTypes', 'ui/fetchStructureTypes', 'ui/fetchRepairPriorities', 'ui/fetchTimezones']);
  });
});
