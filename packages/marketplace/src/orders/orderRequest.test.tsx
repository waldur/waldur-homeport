import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceOrdersApproveByConsumer,
  marketplaceOrdersList,
  marketplaceOrdersRejectByConsumer,
  marketplaceOrdersRetrieve,
} from 'waldur-js-client';

import { OrderRequestButtons } from './OrderRequestButtons';
import { canWithdrawRequest, useOrderRequest } from './useOrderRequest';

const ORDER = {
  uuid: 'o1',
  state: 'pending-consumer' as const,
  created_by_username: 'ann',
  created_by_full_name: 'Ann Lee',
};

const onClosed = vi.fn();

const Request = ({
  username,
  order = ORDER,
  look = 'page',
}: {
  username: string;
  order?: any;
  look?: 'card' | 'page';
}) => {
  const request = useOrderRequest({
    resourceUuid: 'r1',
    order,
    name: 'web-1',
    username,
    queryKey: ['app'],
    texts: {
      approveTitle: 'Create web-1?',
      approveBody: 'It is billed.',
      approved: 'web-1 is approved',
      withdrawBody: 'Nothing was billed.',
    },
    onClosed,
  });
  return <OrderRequestButtons request={request} look={look} />;
};

const buttons = () =>
  screen.queryAllByRole('button').map((button) => button.textContent);

const mayApprove = (yes: boolean) =>
  vi
    .mocked(marketplaceOrdersList)
    .mockResolvedValue({ data: yes ? [{ uuid: 'o1' }] : [] } as any);

describe('withdrawing a request', () => {
  it('is for the requester, while it waits for approval', () => {
    expect(canWithdrawRequest('pending-consumer', true, true)).toBe(true);
    expect(canWithdrawRequest('pending-consumer', false, true)).toBe(false);
    expect(canWithdrawRequest('pending-provider', true, true)).toBe(false);
    expect(canWithdrawRequest('executing', true, true)).toBe(false);
  });

  it('needs the order to be reachable: a member cannot list orders', () => {
    expect(canWithdrawRequest('pending-consumer', true, false)).toBe(false);
  });
});

describe('a request waiting for approval', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mayApprove(false);
    vi.mocked(marketplaceOrdersRetrieve).mockResolvedValue({
      data: {},
    } as any);
    vi.mocked(marketplaceOrdersApproveByConsumer).mockResolvedValue({} as any);
    vi.mocked(marketplaceOrdersRejectByConsumer).mockResolvedValue({} as any);
  });

  it('is approved or declined by whoever may approve it', async () => {
    mayApprove(true);
    const user = userEvent.setup();
    renderWithProviders(<Request username="bob" />);
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(buttons()).toEqual(['Decline', 'Approve']);
    // The confirmation is the modal mock's, which says yes.
    await waitFor(() =>
      expect(marketplaceOrdersApproveByConsumer).toHaveBeenCalledWith({
        path: { uuid: 'o1' },
      }),
    );
    expect(onClosed).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(onClosed).toHaveBeenCalled());
    expect(marketplaceOrdersRejectByConsumer).toHaveBeenCalled();
  });

  it('is withdrawn by whoever asked, saying who did', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Request username="ann" look="card" />);
    await user.click(
      await screen.findByRole('button', { name: 'Withdraw request' }),
    );
    expect(buttons()).toEqual(['Withdraw request']);
    await waitFor(() =>
      expect(marketplaceOrdersRejectByConsumer).toHaveBeenCalledWith({
        path: { uuid: 'o1' },
        body: { consumer_rejection_comment: 'Withdrawn by Ann Lee.' },
      }),
    );
  });

  it('is withdrawn, not declined, by an approver who asked for it', async () => {
    mayApprove(true);
    renderWithProviders(<Request username="ann" look="card" />);
    expect(
      await screen.findByRole('button', { name: 'Approve' }),
    ).toBeInTheDocument();
    expect(buttons()).toEqual(['Approve', 'Withdraw request']);
  });

  it('offers nothing to anyone else, nor to a requester who cannot reach the order', async () => {
    const other = renderWithProviders(<Request username="eve" />);
    await waitFor(() => expect(marketplaceOrdersList).toHaveBeenCalled());
    expect(marketplaceOrdersRetrieve).not.toHaveBeenCalled();
    expect(buttons()).toEqual([]);
    other.unmount();

    vi.mocked(marketplaceOrdersRetrieve).mockRejectedValue(new Error('404'));
    renderWithProviders(<Request username="ann" />);
    await waitFor(() => expect(marketplaceOrdersRetrieve).toHaveBeenCalled());
    expect(buttons()).toEqual([]);
  });

  it('asks and offers nothing once it is approved', () => {
    renderWithProviders(
      <Request username="ann" order={{ ...ORDER, state: 'executing' }} />,
    );
    expect(marketplaceOrdersList).not.toHaveBeenCalled();
    expect(marketplaceOrdersRetrieve).not.toHaveBeenCalled();
    expect(buttons()).toEqual([]);
  });
});
