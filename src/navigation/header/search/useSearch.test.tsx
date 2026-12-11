import { act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  customersList,
  marketplaceResourcesList,
  projectsList,
  proposalProposalsList,
  proposalProtectedCallsList,
  proposalPublicCallsList,
  proposalReviewsList,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { renderHookWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { useSearch } from './useSearch';

vi.mock('@/features/connect', () => ({ isFeatureVisible: () => true }));

let user: any;

const page = (data: any[]) =>
  Promise.resolve({
    data,
    response: { headers: new Headers({ 'x-result-count': `${data.length}` }) },
  }) as any;

const setMode = (mode: string) => {
  (ENV as any).plugins = {
    ...(ENV as any).plugins,
    WALDUR_CORE: {
      ...(ENV as any).plugins?.WALDUR_CORE,
      SERVICE_ACCESS_MODE: mode,
    },
  };
};

const search = (value: string) => {
  const rendered = renderHookWithProviders(() => useSearch());
  act(() => {
    rendered.result.current.setShow(true);
    rendered.result.current.setQuery(value);
  });
  return rendered;
};

describe('useSearch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    user = { uuid: 'applicant', permissions: [{ scope_type: 'proposal' }] };
    vi.mocked(useUser).mockImplementation(() => user);
    vi.mocked(customersList).mockImplementation(() => page([]));
    vi.mocked(projectsList).mockImplementation(() => page([]));
    vi.mocked(marketplaceResourcesList).mockImplementation(() => page([]));
    vi.mocked(proposalProposalsList).mockImplementation(() => page([]));
    vi.mocked(proposalPublicCallsList).mockImplementation(() => page([]));
    vi.mocked(proposalProtectedCallsList).mockImplementation(() => page([]));
    vi.mocked(proposalReviewsList).mockImplementation(() => page([]));
  });

  it('opens on the first group that found something', async () => {
    setMode('calls');
    vi.mocked(projectsList).mockImplementation(() =>
      page([{ uuid: 'p', name: 'Ocean project' }]),
    );
    vi.mocked(proposalReviewsList).mockImplementation(() =>
      page([{ uuid: 'r', proposal_uuid: 'x', proposal_name: 'Ocean model' }]),
    );
    const { result } = search('ocean');

    // Reviews come before Projects in calls mode.
    await waitFor(() => expect(result.current.activeTab).toBe('reviews'), {
      timeout: 2000,
    });
    // Only what a result shows and links by.
    expect(vi.mocked(proposalProposalsList).mock.calls[0][0].query).toEqual({
      query: 'ocean',
      field: [
        'uuid',
        'name',
        'slug',
        'call_name',
        'call_uuid',
        'call_managing_organisation_uuid',
        'created_by_uuid',
      ],
    });
    expect(vi.mocked(proposalReviewsList).mock.calls[0][0].query.field).toEqual(
      [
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
    );
  });

  it('keeps the tab the user picked', async () => {
    setMode('calls');
    vi.mocked(proposalProposalsList).mockImplementation(() =>
      page([{ uuid: 'x', name: 'Ocean model' }]),
    );
    const { result } = search('ocean');
    await waitFor(() => expect(result.current.activeTab).toBe('proposals'), {
      timeout: 2000,
    });

    act(() => result.current.setActiveTab('all'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(result.current.activeTab).toBe('all');
  });

  it('keeps a tab picked before the results arrive', async () => {
    setMode('calls');
    vi.mocked(proposalProposalsList).mockImplementation(() =>
      page([{ uuid: 'x', name: 'Ocean model' }]),
    );
    const { result } = search('ocean');
    act(() => result.current.setActiveTab('projects'));

    await waitFor(() => expect(proposalProposalsList).toHaveBeenCalled(), {
      timeout: 2000,
    });
    await waitFor(() => expect(result.current.callResult.isSuccess).toBe(true));
    expect(result.current.activeTab).toBe('projects');
  });

  it('hands the choice back when the user types a new query', async () => {
    setMode('calls');
    vi.mocked(proposalReviewsList).mockImplementation(() =>
      page([{ uuid: 'r', proposal_uuid: 'x', proposal_name: 'Ocean model' }]),
    );
    const { result } = search('oce');
    act(() => result.current.setActiveTab('projects'));
    act(() => result.current.setQuery('ocean'));

    await waitFor(() => expect(result.current.activeTab).toBe('reviews'), {
      timeout: 2000,
    });
  });

  it('shows what the other lists found when one fails', async () => {
    setMode('calls');
    vi.mocked(proposalProposalsList).mockImplementation(() =>
      page([{ uuid: 'x', name: 'Ocean model' }]),
    );
    vi.mocked(proposalReviewsList).mockImplementation(() =>
      Promise.reject(new Error('Server error')),
    );
    const { result } = search('ocean');

    await waitFor(() => expect(result.current.activeTab).toBe('proposals'), {
      timeout: 2000,
    });
    expect(result.current.callResult.data.proposals).toHaveLength(1);
    expect(result.current.callResult.data.reviewsCount).toBe(0);
  });

  it('keeps the tab while a new query waits for its results', async () => {
    setMode('calls');
    vi.mocked(proposalReviewsList).mockImplementation(() =>
      page([{ uuid: 'r', proposal_uuid: 'x', proposal_name: 'Ocean model' }]),
    );
    const { result } = search('ocean');
    await waitFor(() => expect(result.current.activeTab).toBe('reviews'), {
      timeout: 2000,
    });
    act(() => result.current.setActiveTab('projects'));
    act(() => result.current.setQuery('oceans'));

    // The previous search's results are still the ones shown.
    expect(result.current.activeTab).toBe('projects');
  });

  it('stays on All results when nothing was found', async () => {
    setMode('both');
    const { result } = search('nothing');
    await waitFor(() => expect(proposalReviewsList).toHaveBeenCalled(), {
      timeout: 2000,
    });
    await waitFor(() => expect(result.current.result.isSuccess).toBe(true));
    expect(result.current.activeTab).toBe('all');
  });

  it('searches the managed calls for a call manager, the published ones otherwise', async () => {
    setMode('both');
    user = {
      uuid: 'manager',
      permissions: [
        {
          scope_type: 'call',
          role_name: 'CALL.MANAGER',
          scope_uuid: 'c',
          customer_uuid: 'org',
        },
      ],
    };
    search('ocean');
    await waitFor(() => expect(proposalProtectedCallsList).toHaveBeenCalled(), {
      timeout: 2000,
    });
    expect(proposalPublicCallsList).not.toHaveBeenCalled();
  });

  it('neither requests nor shows call objects in marketplace mode', async () => {
    setMode('marketplace');
    // Not even for a call manager, whose calls would be the protected list.
    user = {
      uuid: 'manager',
      permissions: [
        {
          scope_type: 'call',
          role_name: 'CALL.MANAGER',
          scope_uuid: 'c',
          customer_uuid: 'org',
        },
      ],
    };
    const { result } = search('ocean');
    await waitFor(() => expect(customersList).toHaveBeenCalled(), {
      timeout: 2000,
    });
    await waitFor(() => expect(result.current.result.isSuccess).toBe(true));
    expect(result.current.layout.groups).toEqual([
      'organizations',
      'projects',
      'resources',
    ]);
    expect(proposalProposalsList).not.toHaveBeenCalled();
    expect(proposalReviewsList).not.toHaveBeenCalled();
    expect(proposalPublicCallsList).not.toHaveBeenCalled();
    expect(proposalProtectedCallsList).not.toHaveBeenCalled();
  });
});
