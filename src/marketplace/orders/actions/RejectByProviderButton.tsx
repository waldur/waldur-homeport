import { WarningOctagonIcon, XCircleIcon } from '@phosphor-icons/react';
import { FunctionComponent } from 'react';
import {
  marketplaceOrdersRejectByProvider,
  OrderDetails,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import {
  TABLE_MARKETPLACE_ORDERS,
  TABLE_PENDING_PROVIDER_PUBLIC_ORDERS,
  TABLE_PENDING_PUBLIC_ORDERS,
  TABLE_PUBLIC_ORDERS,
} from '@/marketplace/orders/list/constants';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { isSiteAgentOfferingType } from '@/site-agent/constants';

import { OrderSummaryRows } from './OrderSummaryRows';

interface RejectByProviderButtonProps {
  row: OrderDetails;
  refetch?: () => void;
  as?: React.ComponentType;
  size?: 'sm';
}

export const RejectByProviderButton: FunctionComponent<
  RejectByProviderButtonProps
> = (props) => {
  const { mutate, isPending: isLoading } = useManagedMutation<any, any, any>({
    mutationFn: (result) =>
      marketplaceOrdersRejectByProvider({
        path: { uuid: props.row.uuid },
        body: { provider_rejection_comment: result?.input },
      }),
    successMessage: translate('Order has been rejected.'),
    errorMessage: translate('Unable to reject order.'),
    confirmation: {
      title: translate('Reject order'),
      body: (
        <>
          <OrderSummaryRows order={props.row} />
          <p className="mt-5 mb-5 text-sm text-primary">
            {isSiteAgentOfferingType(props.row.offering_type)
              ? translate(
                  'Provider rejection is expected to be done by Waldur site agent. Doing it manually can lead to a broken state.',
                )
              : translate(
                  "The order won't be provisioned. To get this resource, the customer will need to submit a new order.",
                )}
          </p>
        </>
      ),
      options: {
        type: 'danger',
        iconNode: <WarningOctagonIcon weight="bold" />,
        showInput: true,
        inputLabel: translate('Rejection reason (optional)'),
        positiveButton: translate('Reject'),
        positiveButtonVariant: 'danger',
        negativeButton: translate('Cancel'),
        // The order summary needs more room than a plain yes/no question;
        // matches the Approve dialog.
        size: 'md',
      },
    },
    refetch: props.refetch,
    invalidateQueries: [
      { queryKey: ['table', TABLE_MARKETPLACE_ORDERS] },
      { queryKey: ['table', TABLE_PUBLIC_ORDERS] },
      { queryKey: ['table', TABLE_PENDING_PUBLIC_ORDERS] },
      { queryKey: ['table', TABLE_PENDING_PROVIDER_PUBLIC_ORDERS] },
      { queryKey: ['OrderDetails', props.row.uuid] },
    ],
  });
  return (
    <ActionItem
      as={props.as}
      className={props.as === BaseButton ? 'w-full' : 'text-danger'}
      title={translate('Decline')}
      action={mutate}
      disabled={isLoading}
      variant="danger"
      iconNode={<XCircleIcon weight="bold" />}
      iconColor="danger"
    />
  );
};
