import { CalendarBlankIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { Project } from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { ActionItem } from '@/resource/actions/ActionItem';
import { useUser } from '@/workspace/hooks';

const BatchSetEndDateDialog = lazyComponent(() =>
  import('./BatchSetEndDateDialog').then((module) => ({
    default: module.BatchSetEndDateDialog,
  })),
);

export const BatchSetEndDateAction = ({
  rows,
  refetch,
}: {
  rows: Project[];
  refetch;
}) => {
  const { openDialog } = useModal();
  const user = useUser();

  // The dialog PATCHes end_date, which the backend guards with
  // PROJECT.SET_END_DATE on the customer. It refuses any edit of a removed
  // project, which has to be recovered first.
  const validProjects = useMemo(
    () =>
      rows.filter(
        (project) =>
          !project.is_removed &&
          hasPermission(user, {
            permission: PermissionEnum.SET_PROJECT_END_DATE,
            customerId: project.customer_uuid,
          }),
      ),
    [rows, user],
  );

  const callback = () =>
    openDialog(BatchSetEndDateDialog, {
      resolve: {
        rows: validProjects,
        refetch,
      },
    });

  if (!validProjects.length) return null;

  return (
    <ActionItem
      title={translate('Set end date')}
      action={callback}
      iconNode={<CalendarBlankIcon weight="bold" />}
    />
  );
};
