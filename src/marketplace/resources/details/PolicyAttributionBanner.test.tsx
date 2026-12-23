import { screen, waitFor } from '@testing-library/react';
import { DateTime } from 'luxon';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { marketplaceProjectEstimatedCostPoliciesRetrieve } from 'waldur-js-client';

import { queryClient } from '@/core/queryClient';
import { goToErrorPage } from '@/error/utils';
import { renderWithProviders } from '@/test/harness';

import { PolicyAttributionBanner } from './PolicyAttributionBanner';

vi.mock('@/error/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/error/utils')>()),
  goToErrorPage: vi.fn(),
}));

vi.mock('@/customer/cost-policies/CostPolicyLinks', () => ({
  useCanFixCostPolicy: () => false,
  useCostPolicyDialogs: () => ({}),
}));

const resource = (overrides: Record<string, unknown> = {}) =>
  ({
    paused: true,
    downscaled: false,
    restrict_member_access: false,
    usage_limit_restriction: 'paused',
    usage_limit_resumes_at: null,
    spending_limit_status: [],
    offering_plugin_options: {
      supports_pausing: true,
      supports_downscaling: true,
    },
    offering_components: [{ type: 'tokens', name: 'Tokens' }],
    attributes: {},
    ...overrides,
  }) as any;

const renderBanner = (overrides: Record<string, unknown> = {}) =>
  renderWithProviders(
    <PolicyAttributionBanner resource={resource(overrides)} />,
  );

describe('PolicyAttributionBanner on a resource held by a usage limit', () => {
  // The total never resets, so usage never drops below it on its own.
  it('says a reached all-time limit holds until it is raised or cleared', () => {
    renderBanner({
      spending_limit_status: [
        { component_type: 'tokens', period: 'total', reached: true },
      ],
    });
    expect(
      screen.getByText('Resource paused: usage limit reached'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Held by: Tokens — All-time limit. Access stays paused until the all-time limit is raised or cleared.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/unpaused automatically/)).toBeNull();
  });

  it('says the restriction of a downscaled resource stays as long', () => {
    renderBanner({
      paused: false,
      downscaled: true,
      usage_limit_restriction: 'downscaled',
      spending_limit_status: [
        { component_type: 'tokens', period: 'total', reached: true },
      ],
    });
    expect(
      screen.getByText(
        'Held by: Tokens — All-time limit. The restriction stays until the all-time limit is raised or cleared.',
      ),
    ).toBeInTheDocument();
  });

  it('says when a reached calendar limit resets', () => {
    renderBanner({
      usage_limit_resumes_at: DateTime.now().plus({ days: 3 }).toISO(),
      spending_limit_status: [
        { component_type: 'tokens', period: 'month', reached: true },
      ],
    });
    expect(
      screen.getByText(
        /^Held by: Tokens — Monthly limit\. Access resumes .+, on .+\.$/,
      ),
    ).toBeInTheDocument();
  });

  // A limit-billed component over its limit leaves no time and no total.
  it('keeps the general wording when no spending limit says what lifts it', () => {
    renderBanner();
    expect(
      screen.getByText(
        'Reported usage reached the configured limit. It will be unpaused automatically when usage drops below the limit.',
      ),
    ).toBeInTheDocument();
  });
});

describe('PolicyAttributionBanner on a resource paused by a cost policy', () => {
  afterEach(() => {
    queryClient.clear();
    vi.clearAllMocks();
  });

  it('keeps the page when the policy that paused it is gone', async () => {
    vi.mocked(
      marketplaceProjectEstimatedCostPoliciesRetrieve,
    ).mockRejectedValue({ status: 404, response: { status: 404 } });
    renderWithProviders(
      <PolicyAttributionBanner
        resource={resource({
          usage_limit_restriction: null,
          attributes: {
            _policy_attribution: {
              paused: {
                policy_class: 'ProjectEstimatedCostPolicy',
                policy_uuid: 'deleted-policy',
                action: 'request_pausing',
                scope_name: 'Project A',
                limit_cost: '100',
              },
            },
          },
        })}
      />,
      // The application's client, whose error handler leaves the page on 404.
      { queryClient },
    );

    await waitFor(() =>
      expect(
        marketplaceProjectEstimatedCostPoliciesRetrieve,
      ).toHaveBeenCalledWith({ path: { uuid: 'deleted-policy' } }),
    );
    await waitFor(() =>
      expect(
        queryClient.getQueryState([
          'PolicyAttributionCostPolicy',
          'ProjectEstimatedCostPolicy',
          'deleted-policy',
        ])?.status,
      ).toBe('error'),
    );
    expect(goToErrorPage).not.toHaveBeenCalled();
    expect(screen.getByText('Resource paused by policy')).toBeInTheDocument();
    expect(screen.getByText(/Project A/)).toBeInTheDocument();
  });

  it.each([
    [
      'a lift the policy recorded before the flag was set again',
      {
        policy_class: 'ProjectEstimatedCostPolicy',
        policy_uuid: 'deleted-policy',
        action: 'reset_pausing',
        scope_name: 'Project A',
      },
      'The reason is not recorded or is not visible to you.',
    ],
    [
      'an entry staff wrote',
      { source: 'staff', user_uuid: 'staff-user', timestamp: '2026-10-12' },
      'This was set manually by an administrator.',
    ],
  ])('names no policy for %s', (_, entry, description) => {
    renderWithProviders(
      <PolicyAttributionBanner
        resource={resource({
          usage_limit_restriction: null,
          attributes: { _policy_attribution: { paused: entry } },
        })}
      />,
      { queryClient },
    );

    expect(
      marketplaceProjectEstimatedCostPoliciesRetrieve,
    ).not.toHaveBeenCalled();
    expect(
      screen.queryByText('Resource paused by policy'),
    ).not.toBeInTheDocument();
    expect(screen.getByText(description)).toBeInTheDocument();
  });

  it.each([
    ['is withheld from the reader', undefined],
    ['was never recorded', {}],
    [
      'only tells of an earlier lift',
      {
        _policy_attribution: {
          paused: {
            policy_class: 'ProjectEstimatedCostPolicy',
            policy_uuid: 'deleted-policy',
            action: 'reset_pausing',
          },
        },
      },
    ],
  ])('does not call a pause manual when its origin %s', (_, attributes) => {
    renderBanner({ usage_limit_restriction: null, attributes });

    expect(screen.getByText('Resource paused')).toBeInTheDocument();
    expect(
      screen.getByText('The reason is not recorded or is not visible to you.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/manually/)).not.toBeInTheDocument();
  });

  it('says a pause the grace period holds is the grace period', () => {
    renderWithProviders(
      <PolicyAttributionBanner
        resource={resource({
          usage_limit_restriction: null,
          is_in_grace_period: true,
          grace_period_end_date: '2027-01-30',
          attributes: {
            _policy_attribution: {
              paused: {
                policy_class: 'ProjectEstimatedCostPolicy',
                policy_uuid: 'deleted-policy',
                action: 'reset_pausing',
              },
            },
          },
        })}
      />,
      { queryClient },
    );

    expect(
      screen.getByText('Resource paused: grace period'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Paused because this resource is in its grace period/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('This was set manually by an administrator.'),
    ).not.toBeInTheDocument();
  });

  it('says a pause staff set during the grace period is manual', () => {
    renderWithProviders(
      <PolicyAttributionBanner
        resource={resource({
          usage_limit_restriction: null,
          is_in_grace_period: true,
          attributes: {
            _policy_attribution: { paused: { source: 'staff' } },
          },
        })}
      />,
      { queryClient },
    );

    expect(
      screen.getByText('This was set manually by an administrator.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Resource paused: grace period'),
    ).not.toBeInTheDocument();
  });

  it('names the end date once the grace period that paused it is over', () => {
    renderWithProviders(
      <PolicyAttributionBanner
        resource={resource({
          usage_limit_restriction: null,
          is_in_grace_period: false,
          attributes: {
            _policy_attribution: { paused: { source: 'grace_period' } },
          },
        })}
      />,
      { queryClient },
    );

    expect(
      screen.getByText('Resource paused: end date reached'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Paused because the end date of this resource or its project has passed.',
      ),
    ).toBeInTheDocument();
  });
});
