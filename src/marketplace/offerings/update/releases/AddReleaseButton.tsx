import { PlusCircleIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { BaseButton } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';

const ReleaseFormDialog = lazyComponent(() =>
  import('./ReleaseFormDialog').then((module) => ({
    default: module.ReleaseFormDialog,
  })),
);

export const AddReleaseButton: FC<{
  offering: { url: string };
  refetch(): void;
}> = ({ offering, refetch }) => {
  const { openDialog } = useModal();
  return (
    <BaseButton
      onClick={() =>
        openDialog(ReleaseFormDialog, {
          resolve: { offering, refetch },
          size: 'lg',
        })
      }
      label={translate('Add release')}
      iconNode={<PlusCircleIcon weight="bold" />}
      variant="tertiary"
      size="lg"
    />
  );
};
