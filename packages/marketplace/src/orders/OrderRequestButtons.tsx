import { CheckIcon, XIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton } from 'waldur-ui';

import { OrderRequest } from './useOrderRequest';

/**
 * Approve and Decline for whoever may approve a request, and Withdraw for
 * whoever asked. Nothing for anyone else: the page says who approves.
 *
 * On a `card` they are its footer's small text buttons; on a `page`, the
 * header's, with the one that moves the request on last.
 */
export const OrderRequestButtons: FC<{
  request: OrderRequest;
  look: 'card' | 'page';
}> = ({ request, look }) => {
  const { canApprove, canDecline, canWithdraw, approve, decline, withdraw } =
    request;
  if (!canApprove && !canWithdraw) return null;
  const onCard = look === 'card';
  const size = onCard ? 'sm' : 'lg';

  const approveButton = canApprove && (
    <BaseButton
      key="approve"
      variant={onCard ? 'text-primary' : 'primary'}
      size={size}
      iconNode={onCard ? <CheckIcon weight="bold" /> : undefined}
      label={translate('Approve')}
      pending={approve.isPending}
      onClick={() => approve.mutate()}
    />
  );
  const closeButton = canDecline ? (
    <BaseButton
      key="decline"
      variant={onCard ? 'text-primary' : 'tertiary'}
      size={size}
      iconNode={onCard ? <XIcon weight="bold" /> : undefined}
      label={translate('Decline')}
      pending={decline.isPending}
      onClick={() => decline.mutate({})}
    />
  ) : (
    canWithdraw && (
      <BaseButton
        key="withdraw"
        variant={onCard ? 'text-primary' : 'tertiary'}
        size={size}
        label={translate('Withdraw request')}
        pending={withdraw.isPending}
        onClick={() => withdraw.mutate()}
      />
    )
  );
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {onCard ? [approveButton, closeButton] : [closeButton, approveButton]}
    </div>
  );
};
