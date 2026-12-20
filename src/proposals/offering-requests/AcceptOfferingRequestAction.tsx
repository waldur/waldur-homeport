import { CheckIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { ProviderRequestedOffering } from 'waldur-js-client';

import { AcceptOfferingRequestDialog } from 'waldur-proposals';

import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { ActionItem } from '@/resource/actions/ActionItem';

import { OFFERING_REQUEST_ANSWERED_QUERIES } from './queries';

interface AcceptOfferingRequestActionProps {
  row: ProviderRequestedOffering;
  refetch: () => void;
}

export const AcceptOfferingRequestAction: FC<
  AcceptOfferingRequestActionProps
> = ({ row, refetch }) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      action={() =>
        openDialog(AcceptOfferingRequestDialog, {
          resolve: {
            row,
            refetch,
            invalidateQueries: OFFERING_REQUEST_ANSWERED_QUERIES,
          },
          size: 'lg',
        })
      }
      title={translate('Accept')}
      iconNode={<CheckIcon weight="bold" />}
    />
  );
};
