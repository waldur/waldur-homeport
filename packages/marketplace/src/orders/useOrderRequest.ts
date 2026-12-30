import {
  InvalidateQueryFilters,
  QueryKey,
  useQuery,
} from '@tanstack/react-query';
import { translate } from 'waldur-i18n-runtime';
import {
  marketplaceOrdersList,
  marketplaceOrdersRejectByConsumer,
  marketplaceOrdersRetrieve,
  OrderState,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';

import { useApproveOrder, useDeclineOrder } from './orderMutations';

/** What is read of the order (a resource's `order_in_progress`). */
interface RequestOrder {
  uuid: string;
  state?: OrderState;
  created_by_username?: string;
  created_by_full_name?: string;
}

interface OrderRequestOptions {
  /** The resource the order is for. */
  resourceUuid: string;
  /** Its order, once it is loaded. */
  order?: RequestOrder | null;
  /** What the request is called in the questions and messages. */
  name: string;
  /** The user looking at it. */
  username?: string;
  /** What the queries' keys start with, so the app's refetch reaches them. */
  queryKey: QueryKey;
  /** What approving means for this kind of request, in the app's words. */
  texts: {
    approveTitle: string;
    approveBody: string;
    approved: string;
    approvedDescription?: string;
    /** Why withdrawing costs nothing. */
    withdrawBody: string;
  };
  invalidateQueries?: InvalidateQueryFilters[];
  /** The request was declined or withdrawn. */
  onClosed?(): void;
}

/**
 * Whether the person who asked can still withdraw a request: only while it
 * waits for approval, and only if they can reach the order. The orders API
 * cancels only Basic and Support orders, so a requester withdraws by
 * rejecting it as consumer, which the backend allows its creator then.
 */
export const canWithdrawRequest = (
  state: OrderState | undefined,
  isRequester: boolean,
  canSeeOrder: boolean,
) => isRequester && canSeeOrder && state === 'pending-consumer';

/**
 * A request waiting for approval, for whoever looks at it: whether they may
 * approve it or withdraw it, and doing so. Someone who may approve their own
 * request withdraws it rather than declining it.
 */
export const useOrderRequest = ({
  resourceUuid,
  order,
  name,
  username,
  queryKey,
  texts,
  invalidateQueries,
  onClosed,
}: OrderRequestOptions) => {
  const waiting = order?.state === 'pending-consumer';
  const isRequester = !!username && order?.created_by_username === username;

  // The backend's own answer, which weighs roles, the offering and approval
  // rules, rather than a guess from role names.
  const approvable = useQuery({
    queryKey: [...queryKey, 'can-approve', resourceUuid],
    enabled: waiting,
    queryFn: async () => {
      const { data } = await marketplaceOrdersList({
        query: {
          can_approve_as_consumer: true,
          resource_uuid: resourceUuid,
          page_size: 1,
        },
      });
      return (data ?? []).length > 0;
    },
  });
  // A role without ORDER.LIST (a project member) cannot reach even an order
  // they placed, so cannot withdraw it.
  const reachable = useQuery({
    queryKey: [...queryKey, 'can-see-order', order?.uuid],
    enabled: waiting && isRequester,
    queryFn: async () => {
      try {
        await marketplaceOrdersRetrieve({ path: { uuid: order.uuid } });
        return true;
      } catch {
        return false;
      }
    },
    retry: false,
  });
  const canApprove = waiting && !!approvable.data;
  const canWithdraw = canWithdrawRequest(
    order?.state,
    isRequester,
    // Who may approve it was given it in the list of orders.
    canApprove || !!reachable.data,
  );

  const approve = useApproveOrder(order?.uuid, {
    confirmation: {
      title: texts.approveTitle,
      body: texts.approveBody,
      options: {
        type: 'success',
        positiveButton: translate('Approve'),
        negativeButton: translate('Not now'),
      },
    },
    invalidateQueries,
    closeModal: false,
    successMessage: texts.approved,
    successDescription: texts.approvedDescription,
    errorMessage: translate('Could not approve {name}.', { name }),
  });
  const decline = useDeclineOrder(order?.uuid, {
    confirmation: {
      title: translate('Decline {name}?', { name }),
      body: translate('Whoever asked for it sees your reason.'),
      options: {
        type: 'danger',
        positiveButton: translate('Decline'),
        positiveButtonVariant: 'danger',
        negativeButton: translate('Not now'),
        showInput: true,
        inputLabel: translate('Reason'),
      },
    },
    invalidateQueries,
    closeModal: false,
    successMessage: translate('{name} is declined', { name }),
    errorMessage: translate('Could not decline {name}.', { name }),
    onSuccess: onClosed,
  });
  const withdraw = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      marketplaceOrdersRejectByConsumer({
        path: { uuid: order.uuid },
        body: {
          consumer_rejection_comment: translate('Withdrawn by {name}.', {
            name: order.created_by_full_name || order.created_by_username,
          }),
        },
      }),
    confirmation: {
      title: translate('Withdraw the request for {name}?', { name }),
      body: texts.withdrawBody,
      options: {
        type: 'warning',
        positiveButton: translate('Withdraw'),
        negativeButton: translate('Keep it'),
      },
    },
    invalidateQueries,
    closeModal: false,
    successMessage: translate('The request for {name} is withdrawn', { name }),
    errorMessage: translate('Could not withdraw the request for {name}.', {
      name,
    }),
    onSuccess: onClosed,
  });

  return {
    isRequester,
    canApprove,
    canDecline: canApprove && !isRequester,
    canWithdraw,
    approve,
    decline,
    withdraw,
  };
};

export type OrderRequest = ReturnType<typeof useOrderRequest>;
