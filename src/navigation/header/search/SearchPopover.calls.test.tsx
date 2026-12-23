import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ServiceAccessModeEnum } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { getSearchLayout } from './callSearch';
import { SearchPopover } from './SearchPopover';

vi.mock('@/core/Link', () => ({
  Link: ({ state, params, children, className }) => (
    <a
      href="/test"
      className={className}
      data-state={state}
      data-params={JSON.stringify(params)}
    >
      {children}
    </a>
  ),
}));

vi.mock('../favorite-pages/FavoritePageService', () => ({
  useFavoritePages: () => ({
    favPages: [],
    isCurrentPageFavorite: true,
    addCurrentPageFavorite: vi.fn(),
    addFavoritePage: vi.fn(),
    removeFavorite: vi.fn(),
    isFavorite: () => false,
  }),
}));

vi.mock('@/navigation/sidebar/resources-filter/utils', () => ({
  useOrganizationAndProjectAutocompletesForResources: () => ({
    syncResourceFilters: vi.fn(),
  }),
}));

const done = (data) => ({ data, status: 'success', isLoading: false }) as any;
const idle = { data: undefined, status: 'pending', isLoading: false } as any;

const marketplace = done({
  customers: [],
  customersCount: 0,
  projects: [
    { uuid: 'p1', name: 'Ocean project 1', customer_name: 'Org' },
    { uuid: 'p2', name: 'Ocean project 2', customer_name: 'Org' },
    { uuid: 'p3', name: 'Ocean project 3', customer_name: 'Org' },
    { uuid: 'p4', name: 'Ocean project 4', customer_name: 'Org' },
  ],
  projectsCount: 4,
  resources: [],
  resourcesCount: 0,
  resultsCount: 4,
});

const calls = done({
  proposals: [
    {
      uuid: 'x1',
      title: 'Ocean model',
      subtitle: 'NATIONAL-202611-010 · Regular access',
      to: 'call-management.proposal-details',
      params: { uuid: 'org-1', proposal_uuid: 'x1' },
    },
  ],
  proposalsCount: 1,
  calls: [],
  callsCount: 0,
  reviews: [],
  reviewsCount: 0,
  resultsCount: 1,
});

const render = (mode: ServiceAccessModeEnum, activeTab = 'all') =>
  renderWithProviders(
    <SearchPopover
      result={marketplace}
      callResult={mode === 'marketplace' ? idle : calls}
      layout={getSearchLayout({ permissions: [] }, mode)}
      usersResult={idle}
      adminResults={[]}
      query="ocean"
      show
      setQuery={vi.fn()}
      activeTab={activeTab}
      setActiveTab={vi.fn()}
      isStaffOrSupportUser={false}
      close={vi.fn()}
    />,
  );

const tabNames = () =>
  screen.getAllByRole('tab').map((tab) => tab.textContent.replace(/\d+$/, ''));

const sectionTitles = () =>
  screen.getAllByRole('heading', { level: 6 }).map((h) => h.textContent);

describe('SearchPopover with calls, proposals and reviews', () => {
  it('leads with call objects in calls mode', () => {
    render('calls');

    expect(tabNames()).toEqual([
      'All results',
      'Proposals',
      'Calls',
      'Reviews',
      'Organizations',
      'Projects',
      'Resources',
    ]);
    expect(sectionTitles()).toEqual([
      'Favorites',
      'Proposals',
      'Calls',
      'Reviews',
      'Organizations',
      'Projects',
      'Resources',
    ]);
    expect(
      screen.getByPlaceholderText('Search proposals, calls, reviews…'),
    ).toBeInTheDocument();
  });

  it('shows at most three projects in All results, every one on their tab', () => {
    render('calls');
    const all = screen.getByRole('tabpanel');
    expect(within(all).getAllByText(/Ocean project/)).toHaveLength(3);
  });

  it('links a proposal to the page the hook chose for the user', () => {
    render('calls', 'proposals');
    const link = within(screen.getByRole('tabpanel')).getByRole('link', {
      name: /Ocean model/,
    });
    expect(link).toHaveAttribute(
      'data-state',
      'call-management.proposal-details',
    );
    expect(JSON.parse(link.getAttribute('data-params'))).toEqual({
      uuid: 'org-1',
      proposal_uuid: 'x1',
    });
    expect(link).toHaveTextContent('NATIONAL-202611-010 · Regular access');
  });

  it('puts call objects after the marketplace for a user with marketplace roles', () => {
    render('both');
    expect(tabNames()).toEqual([
      'All results',
      'Organizations',
      'Projects',
      'Resources',
      'Proposals',
      'Calls',
      'Reviews',
    ]);
  });

  it('has no call tabs in marketplace mode', () => {
    render('marketplace');
    expect(tabNames()).toEqual([
      'All results',
      'Organizations',
      'Projects',
      'Resources',
    ]);
    expect(screen.getByPlaceholderText('Search...')).toBeInTheDocument();
  });
});
