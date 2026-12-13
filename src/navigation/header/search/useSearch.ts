import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  customersList,
  marketplaceResourcesList,
  projectsList,
  proposalProposalsList,
  proposalProtectedCallsList,
  proposalPublicCallsList,
  proposalReviewsList,
  usersList,
} from 'waldur-js-client';

import {
  SearchableAdminItem,
  searchAdminRegistry,
} from '@/administration/settings/registry';
import { fetchResultCount } from '@/core/api';
import { SHORT_STALE_TIME } from '@/core/constants';
import { canManageCalls } from '@/navigation/sidebar/CallPublicMenu';
import { RootState } from '@/store/reducers';
import { useUser } from '@/workspace/hooks';

import {
  firstTabWithResults,
  getSearchLayout,
  toCallItem,
  toProposalItem,
  toReviewItem,
} from './callSearch';
import { getIpMatch } from './ipMatch';

const queryFn =
  (query) =>
  async ({ signal }) => {
    const organizationsPromise = customersList({
      signal,
      query: {
        query: query,
        field: ['name', 'display_name', 'uuid', 'abbreviation', 'image'],
      },
    });
    const projectsPromise = projectsList({
      signal,
      query: {
        query: query,
        field: ['name', 'uuid', 'image', 'customer_name', 'customer_uuid'],
      },
    });
    const resourcesPromise = marketplaceResourcesList({
      signal,
      query: {
        query: query,
        state: ['Creating', 'OK', 'Erred', 'Updating', 'Terminating'],
        field: [
          'name',
          'uuid',
          'category_title',
          'offering_thumbnail',
          'customer_name',
          'customer_uuid',
          'project_name',
          'project_uuid',
          'state',
          'backend_metadata',
        ],
      },
    });
    const [organizations, projects, resources] = await Promise.all([
      organizationsPromise,
      projectsPromise,
      resourcesPromise,
    ]);

    const customersCount = fetchResultCount(organizations);
    const projectsCount = fetchResultCount(projects);
    const resourcesCount = fetchResultCount(resources);

    return {
      customers: organizations.data,
      customersCount,
      projects: projects.data,
      projectsCount,
      // Matched against the query these results were fetched for, not the
      // one being typed, so the label always describes this result.
      resources: resources.data.map((resource) => ({
        ...resource,
        ip_match: getIpMatch(resource, query),
      })),
      resourcesCount,
      resultsCount: customersCount + projectsCount + resourcesCount,
    };
  };

type QueryResult = ReturnType<typeof queryFn>;

const CALL_FIELDS = ['uuid', 'name', 'slug', 'customer_name'] as const;
// The calls a user can open from the search: the published ones, everyone's,
// and the calls they manage, drafts included.
const PUBLISHED_CALL_STATES = ['active', 'archived'] as const;

/**
 * Those who manage calls find the calls they manage, which open on their
 * management page, and every other published call, which opens on its public
 * page. A published call they manage is in both lists: it is shown and
 * counted once.
 */
const searchCalls = async (
  query: string,
  managesCalls: boolean,
  signal: AbortSignal,
) => {
  const published = proposalPublicCallsList({
    signal,
    query: { query, field: [...CALL_FIELDS] },
  });
  if (!managesCalls) {
    const answer = await published;
    return {
      data: answer.data.map((call) => ({ ...call, managed: false })),
      count: fetchResultCount(answer),
    };
  }
  const [managed, publishedAndManaged, others] = await Promise.all([
    proposalProtectedCallsList({
      signal,
      query: { query, field: [...CALL_FIELDS] },
    }),
    // Only counted, to count each published call once.
    proposalProtectedCallsList({
      signal,
      query: {
        query,
        state: [...PUBLISHED_CALL_STATES],
        field: ['uuid'],
        page_size: 1,
      },
    }),
    published,
  ]);
  const managedUuids = new Set(managed.data.map((call) => call.uuid));
  return {
    data: [
      ...managed.data.map((call) => ({ ...call, managed: true })),
      ...others.data
        .filter((call) => !managedUuids.has(call.uuid))
        .map((call) => ({ ...call, managed: false })),
    ],
    count:
      fetchResultCount(managed) +
      fetchResultCount(others) -
      fetchResultCount(publishedAndManaged),
  };
};

// Each list finds only what the user may already list there, and returns
// only what a result shows and links by.
const callQueryFn =
  (query: string, managesCalls: boolean) =>
  async ({ signal }) => {
    // Settled one by one: a list that fails finds nothing, and the others
    // still show what they found.
    const [proposals, calls, reviews] = await Promise.allSettled([
      proposalProposalsList({
        signal,
        query: {
          query,
          field: [
            'uuid',
            'name',
            'slug',
            'call_name',
            'call_uuid',
            'call_managing_organisation_uuid',
            'created_by_uuid',
          ],
        },
      }),
      searchCalls(query, managesCalls, signal),
      proposalReviewsList({
        signal,
        query: {
          query,
          field: [
            'uuid',
            'proposal_uuid',
            'proposal_name',
            'proposal_slug',
            'reviewer_uuid',
            'reviewer_full_name',
            'anonymous_reviewer_name',
            'call_uuid',
            'call_managing_organisation_uuid',
          ],
        },
      }),
    ]);
    const rows = <T>(answer: PromiseSettledResult<{ data: T[] }>) =>
      answer.status === 'fulfilled' ? answer.value.data : [];
    const count = (
      answer: PromiseSettledResult<Parameters<typeof fetchResultCount>[0]>,
    ) => (answer.status === 'fulfilled' ? fetchResultCount(answer.value) : 0);
    const proposalsCount = count(proposals);
    const callsCount = calls.status === 'fulfilled' ? calls.value.count : 0;
    const reviewsCount = count(reviews);
    return {
      proposals: rows(proposals),
      proposalsCount,
      calls: rows(calls),
      callsCount,
      reviews: rows(reviews),
      reviewsCount,
      resultsCount: proposalsCount + callsCount + reviewsCount,
    };
  };

type CallRows = Awaited<ReturnType<ReturnType<typeof callQueryFn>>>;

// Where a result opens depends on the user's roles, so the links are made
// from the rows as they are read, never kept from an earlier user.
const toCallSearchItems = (rows: CallRows, user) => ({
  ...rows,
  proposals: rows.proposals.map((proposal) => toProposalItem(user, proposal)),
  calls: rows.calls.map((call) => toCallItem(call, call.managed)),
  reviews: rows.reviews.map((review) => toReviewItem(user, review)),
});

export const useSearch = () => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [show, setShow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 500);
    return () => clearTimeout(timer);
  }, [query]);

  const [activeTab, setActiveTab] = useState('all');
  // Whether the user chose a tab for this search: until then the search
  // opens on the first group that found something.
  // A new query is a new search: typing hands the choice back, while a tab
  // picked before its results arrive is kept.
  const [tabPicked, setTabPicked] = useState(false);
  const pickTab = useCallback((tab: string) => {
    setTabPicked(true);
    setActiveTab(tab);
  }, []);
  const changeQuery = useCallback((value: string) => {
    setTabPicked(false);
    setQuery(value);
  }, []);

  const user = useUser();
  const isStaffOrSupportUser = Boolean(user?.is_staff || user?.is_support);
  const layout = useMemo(() => getSearchLayout(user), [user]);
  const managesCalls = canManageCalls(user);

  const adminResults = useMemo<SearchableAdminItem[]>(() => {
    if (!show || !isStaffOrSupportUser || !query.trim()) {
      return [];
    }
    const state = { workspace: { user } } as unknown as RootState;
    return searchAdminRegistry(query, state);
  }, [show, isStaffOrSupportUser, query, user]);

  const handleClickOutside = useCallback(
    (e) => {
      const popup = document.getElementById('GlobalSearch');
      const input = document.getElementById('searchContainer');
      if (!popup || !input) {
        return;
      }
      if (!popup.contains(e.target) && !input.contains(e.target)) {
        setShow(false);
      }
    },
    [setShow],
  );

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [handleClickOutside]);

  const result = useQuery<{}, {}, Awaited<ReturnType<QueryResult>>>({
    queryKey: ['global-search', debouncedQuery],
    queryFn: queryFn(debouncedQuery),
    staleTime: SHORT_STALE_TIME,
    placeholderData: keepPreviousData,
    enabled: show && debouncedQuery.length > 0,
  });

  const selectCallItems = useCallback(
    (rows: CallRows) => toCallSearchItems(rows, user),
    [user],
  );
  const callResult = useQuery({
    queryKey: ['global-search-calls', debouncedQuery, user?.uuid, managesCalls],
    queryFn: callQueryFn(debouncedQuery, managesCalls),
    select: selectCallItems,
    staleTime: SHORT_STALE_TIME,
    placeholderData: keepPreviousData,
    enabled: show && layout.searchesCalls && debouncedQuery.length > 0,
  });

  // Once every group has answered for this search, found something or
  // failed, and only until the user picks a tab themselves.
  const answered = (query: { status: string; isPlaceholderData: boolean }) =>
    query.status !== 'pending' && !query.isPlaceholderData;
  const settled =
    answered(result) && (!layout.searchesCalls || answered(callResult));
  const counts = {
    organizations: result.data?.customersCount,
    projects: result.data?.projectsCount,
    resources: result.data?.resourcesCount,
    proposals: callResult.data?.proposalsCount,
    calls: callResult.data?.callsCount,
    reviews: callResult.data?.reviewsCount,
  };
  const openingTab =
    debouncedQuery && settled ? firstTabWithResults(layout, counts) : 'all';
  // Only for the query in the box: while a new one waits out the debounce,
  // the results still answer the previous one.
  const current = debouncedQuery === query;
  useEffect(() => {
    if (!tabPicked && current && (settled || !debouncedQuery)) {
      setActiveTab(openingTab);
    }
  }, [tabPicked, current, settled, debouncedQuery, openingTab]);

  const usersResult = useQuery({
    queryKey: ['global-search-users', debouncedQuery],
    queryFn: async ({ signal }) => {
      const response = await usersList({
        signal,
        query: {
          query: debouncedQuery,
          field: [
            'uuid',
            'full_name',
            'email',
            'phone_number',
            'organization',
            'permissions',
            'is_active',
            'has_active_session',
          ],
          page_size: 50,
        },
      });
      return {
        users: response.data,
        usersCount: fetchResultCount(response),
      };
    },
    enabled: show && isStaffOrSupportUser && debouncedQuery.length > 0,
    staleTime: SHORT_STALE_TIME,
    placeholderData: keepPreviousData,
  });

  return {
    query,
    setQuery: changeQuery,
    result,
    callResult,
    layout,
    usersResult,
    adminResults,
    show,
    setShow,
    activeTab,
    setActiveTab: pickTab,
    isStaffOrSupportUser,
  };
};

export type SearchResult = ReturnType<typeof useSearch>['result'];
export type CallSearchResult = ReturnType<typeof useSearch>['callResult'];
export type UsersSearchResult = ReturnType<typeof useSearch>['usersResult'];
