import { BellIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { CallWorkflowStep } from 'waldur-js-client';

import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { Call } from '@/proposals/types';
import { stepName } from '@/proposals/workflow/constants';
import { StepNotificationsDialog } from '@/proposals/workflow-description/mail/StepNotificationsDialog';
import { ActionItem } from '@/resource/actions/ActionItem';

interface OwnProps {
  row: CallWorkflowStep;
  call: Call;
}

/** The mail the step sends: its rules, previews and wording, in a dialog. */
export const WorkflowStepNotificationsAction = ({ row, call }: OwnProps) => {
  const { openDialog } = useModal();
  const open = useCallback(() => {
    openDialog(StepNotificationsDialog, {
      resolve: {
        callUuid: call.uuid,
        stepKey: row.key,
        stepName: stepName(row),
      },
      size: 'xl',
    });
  }, [call.uuid, row, openDialog]);

  return (
    <ActionItem
      title={translate('Notifications')}
      action={open}
      iconNode={<BellIcon weight="bold" />}
    />
  );
};
