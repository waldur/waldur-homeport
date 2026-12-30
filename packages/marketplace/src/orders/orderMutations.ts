import {
  marketplaceOrdersApproveByConsumer,
  marketplaceOrdersRejectByConsumer,
} from 'waldur-js-client';
import { ManagedMutationProps, useManagedMutation } from 'waldur-shell';

type Options<TVariables> = Omit<
  ManagedMutationProps<unknown, unknown, TVariables>,
  'mutationFn'
>;

/** Approve an order for the organization that asked for it. The messages, and
 * whether it is confirmed first, are the caller's. */
export const useApproveOrder = (orderUuid: string, options: Options<void>) =>
  useManagedMutation<unknown, unknown, void>({
    ...options,
    mutationFn: () =>
      marketplaceOrdersApproveByConsumer({ path: { uuid: orderUuid } }),
  });

/** Turn an order down for the organization that asked for it. The reason is
 * what a confirmation with an input gives (`input`). */
export const useDeclineOrder = (
  orderUuid: string,
  options: Options<{ input?: string }>,
) =>
  useManagedMutation<unknown, unknown, { input?: string }>({
    ...options,
    mutationFn: (variables) =>
      marketplaceOrdersRejectByConsumer({
        path: { uuid: orderUuid },
        body: { consumer_rejection_comment: variables?.input ?? '' },
      }),
  });
