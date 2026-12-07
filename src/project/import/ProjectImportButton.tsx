import { DownloadIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { BaseButton, MenuActionItem } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n/translate';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { useUser } from '@/workspace/hooks';
import { Customer } from '@/workspace/types';

import { canOfferProjectCreate } from '../canOfferProjectCreate';

const ProjectImportDialog = lazyComponent(() =>
  import('./ProjectImportDialog').then((module) => ({
    default: module.ProjectImportDialog,
  })),
);

interface ProjectImportButtonProps {
  customer?: Customer;
  refetch?;
  asDropdownItem?: boolean;
}

export const ProjectImportButton: FC<ProjectImportButtonProps> = ({
  customer,
  refetch,
  asDropdownItem,
}) => {
  const user = useUser();
  const { openDialog } = useModal();
  if (!user) return null;
  const disabled =
    customer &&
    !hasPermission(user, {
      permission: PermissionEnum.CREATE_PROJECT,
      customerId: customer.uuid,
    });
  const hasNoPermission = !customer && !canOfferProjectCreate(user);

  if (disabled || hasNoPermission) {
    return null;
  }

  const openImportDialog = () =>
    openDialog(ProjectImportDialog, {
      size: 'lg',
      formId: 'BulkImportProjects',
      resolve: {
        customer,
        refetch,
      },
    });

  return asDropdownItem ? (
    <MenuActionItem
      action={openImportDialog}
      label={translate('Bulk import')}
      iconNode={<DownloadIcon weight="bold" />}
    />
  ) : (
    <BaseButton
      label={translate('Bulk import')}
      onClick={openImportDialog}
      iconNode={<DownloadIcon weight="bold" />}
      variant="tertiary"
      size="lg"
    />
  );
};
