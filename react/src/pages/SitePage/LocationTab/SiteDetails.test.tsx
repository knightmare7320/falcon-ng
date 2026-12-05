import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import SiteDetails from './SiteDetails';
import type { Site } from '../../../util/site.model';

// The shape the API answers with (see server/src/test/snapshots/site.json).
const site: Site = {
  siteId: 8375, cascadeCode: 'CH03XC254', siteName: 'Unknown', siteTypeId: 1, siteTypeName: 'Macro Site',
  address: '6131 N Northwest Hwy', city: 'Chicago', state: 'IL', zipCode: '60631', county: 'Cook',
  latitude: 41.99, longitude: -87.8, elevation: 59, structureTypeId: 5, structureTypeName: 'Rooftop',
  repairPriorityId: 1, repairPriorityName: 'within 1 week', timezoneId: 1, timezoneName: 'US/Central',
  regionId: 3, regionName: 'Northeast', l4MarketId: 17, l4MarketName: 'WILL', l5MarketId: 35,
  l5MarketName: 'Illinois North', orgClusterId: 177, orgClusterName: 'Northside',
  createdBy: 'Brian Knight', createDate: '2001-12-04T03:06:25.000Z',
  modifiedBy: 'NRM Interface Auto', modifiedDate: '2014-08-04T10:00:00.000Z',
};

function renderDetails(overrides: Partial<Site>, authState = 'none') {
  const store = configureStore({ reducer: { site: (s = {}) => s } });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <SiteDetails site={{ ...site, ...overrides }} authState={authState} />
      </MemoryRouter>
    </Provider>
  );
}

describe('SiteDetails', () => {
  it('shows who created and who last modified the site, with the dates', () => {
    renderDetails({});
    expect(screen.getByText(/Brian Knight on 12\/\d+\/2001/)).toBeInTheDocument();
    expect(screen.getByText(/NRM Interface Auto on 8\/\d+\/2014/)).toBeInTheDocument();
  });

  it('shows the timezone', () => {
    renderDetails({});
    expect(screen.getByText('US/Central')).toBeInTheDocument();
  });

  // About 3,700 sites were never modified and about 3,000 have no timezone. The server
  // used to hide them completely; now they arrive with these fields null.
  describe('a site that was never modified and has no timezone', () => {
    const never = { timezoneId: null, timezoneName: null, modifiedBy: null, modifiedDate: null };

    it('renders without the modified and timezone rows, and never prints "null"', () => {
      const { container } = renderDetails(never);
      expect(screen.queryByText('Modified by:')).toBeNull();
      expect(screen.queryByText(/Time ?zone/i)).toBeNull();
      expect(container.textContent).not.toMatch(/null|undefined|Invalid date/i);
    });

    it('still shows everything else, including who created it', () => {
      renderDetails(never);
      expect(screen.getByText('Chicago', { exact: false })).toBeInTheDocument();
      expect(screen.getByText(/Brian Knight on/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Northside' })).toHaveAttribute('href', '/browse/orgCluster/177');
    });
  });

  it('offers editing only to a logged-in user', () => {
    renderDetails({}, 'none');
    expect(screen.queryByText('edit site details')).toBeNull();
    renderDetails({}, 'ok');
    expect(screen.getByText('edit site details')).toBeInTheDocument();
  });
});
