import { CopyIcon } from '@phosphor-icons/react';
import { checklistsAdminDuplicate } from 'waldur-js-client';

import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';

export const ChecklistDuplicateAction = ({ row, refetch }) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () => checklistsAdminDuplicate({ path: { uuid: row.uuid } }),
    successMessage: translate('Checklist has been duplicated.'),
    errorMessage: translate('Unable to duplicate checklist.'),
    refetch,
  });

  return (
    <ActionItem
      title={translate('Duplicate')}
      action={mutate}
      disabled={isPending}
      iconNode={<CopyIcon weight="bold" />}
    />
  );
};
