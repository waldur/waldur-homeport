import { PlusCircleIcon } from '@phosphor-icons/react';
import { FC, useCallback } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { BaseButton, useModal } from 'waldur-ui';

import { RequestChangeProps } from './applicantChange';

interface AddResourceRequestButtonProps extends Omit<
  RequestChangeProps,
  'changeNote'
> {
  proposal: Proposal;
  refetch(): void;
}

export const AddResourceRequestButton: FC<AddResourceRequestButtonProps> = ({
  proposal,
  refetch,
  FormDialog,
  confirmChange,
}) => {
  const { openDialog } = useModal();
  const openAddResourceDialog = useCallback(async () => {
    const confirmed =
      !confirmChange ||
      (await confirmChange(
        translate('Add a resource request to the proposal.'),
      ));
    if (!confirmed) return;
    openDialog(FormDialog, {
      resolve: { proposal, refetch },
      size: 'lg',
    });
  }, [confirmChange, openDialog, FormDialog, proposal, refetch]);

  return (
    // Medium: the card's title row, like the team block's, is not the page's
    // primary action bar.
    <BaseButton
      label={translate('Add resource')}
      iconNode={<PlusCircleIcon weight="bold" />}
      onClick={openAddResourceDialog}
      variant="tertiary"
    />
  );
};
