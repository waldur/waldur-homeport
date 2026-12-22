import { GearSixIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { CallWorkflowStep } from 'waldur-js-client';
import type { ProtectedCall as Call } from 'waldur-js-client';
import { useModal } from 'waldur-ui';
import { MenuActionItem } from 'waldur-ui';

import { WorkflowStepConfigDialog } from './WorkflowStepConfigDialog';

interface OwnProps {
  row: CallWorkflowStep;
  call: Call;
  refetch(): void;
}

export const WorkflowStepConfigureAction = ({
  row,
  call,
  refetch,
}: OwnProps) => {
  const { openDialog } = useModal();
  const open = useCallback(() => {
    openDialog(WorkflowStepConfigDialog, {
      resolve: { call, step: row, refetch },
      size: 'lg',
    });
  }, [call, row, refetch, openDialog]);

  return (
    <MenuActionItem
      label={translate('Configure')}
      action={open}
      iconNode={<GearSixIcon weight="bold" />}
    />
  );
};
