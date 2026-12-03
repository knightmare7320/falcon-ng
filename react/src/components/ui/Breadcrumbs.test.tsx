import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import uiReducer from '../../store/ui.slice';
import Breadcrumbs from './Breadcrumbs';

// One chain: Region 1 > L4 10 > L5 100 > Cluster 1000
function renderCrumbs(props: React.ComponentProps<typeof Breadcrumbs>) {
  const base = uiReducer(undefined, { type: '@@init' });
  const store = configureStore({
    reducer: { ui: uiReducer },
    preloadedState: {
      ui: {
        ...base,
        regions: [{ id: 1, name: 'Midwest' }],
        l4Markets: [{ id: 10, name: 'Chicago', parentId: 1 }],
        l5Markets: [{ id: 100, name: 'North', parentId: 10 }],
        orgClusters: [{ id: 1000, name: 'Cluster 1', parentId: 100 }],
      },
    },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <Breadcrumbs {...props} />
      </MemoryRouter>
    </Provider>
  );
}

const crumbText = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('li')).map((li) => li.textContent?.trim());

describe('Breadcrumbs', () => {
  it('shows only the home icon, unlinked, when nothing is selected', () => {
    const { container } = renderCrumbs({});
    expect(crumbText(container)).toEqual(['']);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('resolves the whole parent chain from just an org cluster id', () => {
    const { container } = renderCrumbs({ orgClusterId: 1000 });
    expect(crumbText(container)).toEqual(['', 'Midwest', 'Chicago', 'North', 'Cluster 1']);
  });

  it('links every ancestor, and leaves the current level as plain text', () => {
    renderCrumbs({ orgClusterId: 1000 });
    expect(screen.getByRole('link', { name: 'Midwest' })).toHaveAttribute('href', '/browse/region/1');
    expect(screen.getByRole('link', { name: 'Chicago' })).toHaveAttribute('href', '/browse/l4Market/10');
    expect(screen.getByRole('link', { name: 'North' })).toHaveAttribute('href', '/browse/l5Market/100');
    expect(screen.queryByRole('link', { name: 'Cluster 1' })).toBeNull();
    expect(screen.getByText('Cluster 1')).toBeInTheDocument();
  });

  it('links the home icon to /browse once a region is known', () => {
    const { container } = renderCrumbs({ l4MarketId: 10 });
    expect(container.querySelector('a[href="/browse"]')).not.toBeNull();
  });

  it('links the cluster and appends the cascade code on a site page', () => {
    const { container } = renderCrumbs({ orgClusterId: 1000, cascadeCode: 'CH03XC254' });
    expect(screen.getByRole('link', { name: 'Cluster 1' })).toHaveAttribute('href', '/browse/orgCluster/1000');
    const crumbs = crumbText(container);
    expect(crumbs[crumbs.length - 1]).toBe("CH03XC254");
  });

  it('stops at the deepest level it can resolve when a parent is unknown', () => {
    const { container } = renderCrumbs({ l5MarketId: 999 });
    expect(crumbText(container)).toEqual(['']);
  });
});
