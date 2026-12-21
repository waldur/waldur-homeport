import { useCurrentStateAndParams } from '@uirouter/react';
import { FC } from 'react';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { LayoutWarningBar } from '@/navigation/LayoutWarningBar';
import { router } from '@/router';
import { USER_TOS_MANAGEMENT_STATE } from '@/user/constants';

import { usePendingTosOfferings } from './hooks/usePendingTosOfferings';

/** Pages that already show which terms are not accepted. */
const HIDDEN_ON_STATES = [
  USER_TOS_MANAGEMENT_STATE,
  'marketplace-resource-details',
];

/**
 * Cannot be dismissed: access stays blocked until the terms are accepted, and
 * accepting them removes the bar.
 */
export const PendingTosWarningBar: FC = () => {
  const { state } = useCurrentStateAndParams();
  const { data: offerings } = usePendingTosOfferings();

  if (!offerings?.length || HIDDEN_ON_STATES.includes(state.name)) {
    return null;
  }

  return (
    <LayoutWarningBar
      variant="danger"
      title={translate('Action required: Terms of Service not accepted.')}
      actions={
        <BaseButton
          variant="danger"
          size="sm"
          onClick={() => router.stateService.go(USER_TOS_MANAGEMENT_STATE)}
          label={translate('Review and accept')}
        />
      }
    >
      {offerings.length === 1
        ? translate(
            'Your access to {offering} is blocked until you accept its Terms of Service.',
            { offering: offerings[0].name },
          )
        : translate(
            'Your access to {count} offerings is blocked until you accept their Terms of Service.',
            { count: offerings.length },
          )}
    </LayoutWarningBar>
  );
};
