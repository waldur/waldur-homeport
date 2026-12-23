import { screen, waitFor } from '@testing-library/react';
import { FC, PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceProjectEstimatedCostPoliciesRetrieve,
  marketplaceResourcesList,
} from 'waldur-js-client';

import { LayoutSlotsProvider, useLayoutSlots } from '@/navigation/slots';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ProjectResourceAlerts } from './ProjectResourceAlerts';

// The bars show in Layout's announcements slot.
const Shell: FC<PropsWithChildren> = ({ children }) => {
  const { value, slotRef } = useLayoutSlots();
  return (
    <LayoutSlotsProvider value={value}>
      <div data-testid="announcements" ref={slotRef.announcements} />
      {children}
    </LayoutSlotsProvider>
  );
};

const renderAlerts = () =>
  renderWithProviders(
    <Shell>
      <ProjectResourceAlerts project={project} />
    </Shell>,
  );

const project = { uuid: 'project', customer_uuid: 'customer' } as any;

const pausedBy = (policy_uuid: string, uuid: string) => ({
  uuid,
  name: uuid,
  state: 'OK',
  paused: true,
  offering_plugin_options: { supports_pausing: true },
  attributes: {
    _policy_attribution: {
      paused: {
        policy_class: 'ProjectEstimatedCostPolicy',
        policy_uuid,
        action: 'request_pausing',
        limit_cost: '1425',
      },
    },
  },
});

const mockResources = (lists: { paused?: object[]; byEndDate?: object[] }) =>
  vi.mocked(marketplaceResourcesList).mockImplementation((({ query }) =>
    Promise.resolve({
      data: query.paused
        ? (lists.paused ?? [])
        : query.has_terminate_date
          ? (lists.byEndDate ?? [])
          : [],
    })) as any);

describe('ProjectResourceAlerts', () => {
  beforeEach(() => {
    vi.mocked(useUser).mockReturnValue({ permissions: [] } as any);
    vi.mocked(
      marketplaceProjectEstimatedCostPoliciesRetrieve,
    ).mockRejectedValue(new Error('404'));
  });

  it('shows one alert for the resources one policy paused', async () => {
    mockResources({ paused: [pausedBy('p1', 'cpu'), pausedBy('p1', 'gpu')] });
    renderAlerts();
    expect(await screen.findByText(/^2 resources are paused/)).toBeVisible();
    expect(screen.getByText('cpu')).toBeVisible();
    expect(screen.getByText('gpu')).toBeVisible();
  });

  it('gives no amount to a user who may not read the policy', async () => {
    mockResources({ paused: [pausedBy('p1', 'cpu')] });
    const { container } = renderAlerts();
    await screen.findByText('Set by a policy: Project cost policy.');
    expect(container).not.toHaveTextContent(/1,?425/);
    expect(screen.queryByText('Details')).not.toBeInTheDocument();
  });

  it('separates the policies', async () => {
    mockResources({ paused: [pausedBy('p1', 'cpu'), pausedBy('p2', 'gpu')] });
    renderAlerts();
    expect(await screen.findAllByText(/^1 resource is paused/)).toHaveLength(2);
  });

  it('warns about a resource past its end date, not one ending later', async () => {
    mockResources({
      byEndDate: [
        { uuid: 'old', name: 'old', end_date: '2020-01-01' },
        {
          uuid: 'grace',
          name: 'grace',
          end_date: '2020-01-01',
          is_in_grace_period: true,
          paused: true,
          offering_plugin_options: { supports_pausing: true },
        },
        { uuid: 'new', name: 'new', end_date: '2999-01-01' },
      ],
    });
    renderAlerts();
    await screen.findByText(/^1 resource is past its end date/);
    expect(screen.getByText('old')).toBeVisible();
    expect(screen.queryByText('grace')).not.toBeInTheDocument();
    expect(screen.queryByText('new')).not.toBeInTheDocument();
  });

  it('goes away once the pause is lifted, without a new visit', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mockResources({ paused: [pausedBy('p1', 'cpu')] });
      renderAlerts();
      await screen.findByText(/^1 resource is paused/);

      mockResources({});
      await vi.advanceTimersByTimeAsync(60_000);

      await waitFor(() =>
        expect(
          screen.queryByText(/^1 resource is paused/),
        ).not.toBeInTheDocument(),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the figures of the policy up to date', async () => {
    const policy = (current_cost: string) =>
      ({
        data: {
          uuid: 'p1',
          limit_cost: 1425,
          current_cost,
          trigger_status: { triggered: true, gate: 'credit_exhausted' },
        },
      }) as any;
    const retrieve = vi.mocked(marketplaceProjectEstimatedCostPoliciesRetrieve);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mockResources({ paused: [pausedBy('p1', 'cpu')] });
      retrieve.mockResolvedValue(policy('1800.00'));
      renderAlerts();
      expect(await screen.findByText(/1,800/)).toBeVisible();

      retrieve.mockResolvedValue(policy('1950.00'));
      await vi.advanceTimersByTimeAsync(60_000);

      expect(await screen.findByText(/1,950/)).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not call a pause manual when its origin is withheld', async () => {
    mockResources({
      paused: [{ ...pausedBy('p1', 'cpu'), attributes: undefined }],
    });
    renderAlerts();
    await screen.findByText(/^1 resource is paused/);
    expect(screen.queryByText(/Manually set/)).not.toBeInTheDocument();
  });

  it('does not read a resource name as a link of its own', async () => {
    const name = '[click](https://example.com)';
    mockResources({ paused: [{ ...pausedBy('p1', 'cpu'), name }] });
    renderAlerts();
    expect(await screen.findByText(name)).toBeVisible();
  });

  it('warns about a resource in its grace period that nothing paused', async () => {
    mockResources({
      byEndDate: [
        {
          uuid: 'a',
          name: 'running',
          end_date: '2020-01-01',
          is_in_grace_period: true,
        },
        {
          uuid: 'b',
          name: 'ending',
          end_date: '2020-01-01',
          state: 'Terminating',
        },
      ],
    });
    renderAlerts();
    await screen.findByText(/^1 resource is past its end date/);
    expect(screen.getByText('running')).toBeVisible();
    expect(screen.queryByText('ending')).not.toBeInTheDocument();
  });

  it('gives the figures and a fix to an owner', async () => {
    vi.mocked(useUser).mockReturnValue({
      permissions: [
        {
          scope_type: 'customer',
          scope_uuid: 'customer',
          role_name: 'CUSTOMER.OWNER',
        },
      ],
    } as any);
    vi.mocked(
      marketplaceProjectEstimatedCostPoliciesRetrieve,
    ).mockResolvedValue({
      data: {
        uuid: 'p1',
        limit_cost: 1425,
        current_cost: '1800.00',
        trigger_status: { triggered: true, gate: 'credit_exhausted' },
      },
    } as any);
    mockResources({ paused: [pausedBy('p1', 'cpu')] });
    renderAlerts();
    expect(await screen.findByText('Fix…')).toBeVisible();
    expect(screen.getByText('Details')).toBeVisible();
    expect(screen.getByText(/1,425/)).toBeVisible();
  });

  it('shows nothing when all is well or the lookup fails', async () => {
    mockResources({});
    const ok = renderAlerts();
    await waitFor(() => expect(marketplaceResourcesList).toHaveBeenCalled());
    expect(screen.getByTestId('announcements')).toBeEmptyDOMElement();
    ok.unmount();

    vi.mocked(marketplaceResourcesList).mockRejectedValue(new Error('500'));
    vi.mocked(marketplaceResourcesList).mockClear();
    renderAlerts();
    await waitFor(() => expect(marketplaceResourcesList).toHaveBeenCalled());
    expect(screen.getByTestId('announcements')).toBeEmptyDOMElement();
  });
});
