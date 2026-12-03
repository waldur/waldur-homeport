import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  CopyIcon,
  FlagIcon,
  TagIcon,
  UserIcon,
} from '@phosphor-icons/react';
import { FC } from 'react';
import { feedbackReportsEscalate } from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { hasSupport } from '@/issues/hooks';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { DialogActionItem } from '@/resource/actions/DialogActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';

import { FeedbackReport } from '../types';

import type { TriageMode } from './TriageDialog';

const TriageDialog = lazyComponent(() =>
  import('./TriageDialog').then((module) => ({
    default: module.TriageDialog,
  })),
);

const CLOSED = ['done', 'wont_fix', 'duplicate'];

const triage = (mode: TriageMode, title: string, icon: JSX.Element) => {
  const Action: FC<{ row: FeedbackReport; refetch }> = ({ row, refetch }) => (
    <DialogActionItem
      title={title}
      modalComponent={TriageDialog}
      dialogSize={mode === 'state' || mode === 'assign' ? 'sm' : undefined}
      resource={row}
      extraResolve={{ refetch, mode }}
      iconNode={icon}
    />
  );
  return Action;
};

const SetStateAction = triage(
  'state',
  translate('Set state'),
  <FlagIcon weight="bold" />,
);
const AssignAction = triage(
  'assign',
  translate('Assign'),
  <UserIcon weight="bold" />,
);
const TagsAction = triage(
  'tags',
  translate('Edit tags and note'),
  <TagIcon weight="bold" />,
);
const DuplicateAction = triage(
  'duplicate',
  translate('Mark as duplicate'),
  <CopyIcon weight="bold" />,
);
const CloseAction = triage(
  'close',
  translate('Close with a reply'),
  <CheckCircleIcon weight="bold" />,
);

const EscalateAction: FC<{ row: FeedbackReport; refetch }> = ({
  row,
  refetch,
}) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () => feedbackReportsEscalate({ path: { uuid: row.uuid } }),
    refetch,
    successMessage: translate('A support request has been created.'),
    errorMessage: translate('Unable to create a support request.'),
    confirmation: {
      title: translate('Escalate to a support request'),
      body: translate(
        'Creates a support request with the author as caller, and the comment, page details and screenshot attached.',
      ),
    },
  });
  return (
    <ActionItem
      title={translate('Escalate to support request')}
      iconNode={<ArrowSquareOutIcon weight="bold" />}
      action={mutate}
      disabled={isPending || Boolean(row.issue_uuid)}
      tooltip={
        row.issue_uuid
          ? translate('Already escalated as {key}.', { key: row.issue_key })
          : undefined
      }
    />
  );
};

export const FeedbackReportActions: FC<{ row: FeedbackReport; refetch }> = ({
  row,
  refetch,
}) => {
  const closed = CLOSED.includes(row.state);
  return (
    <ActionsDropdown
      row={row}
      refetch={refetch}
      actions={[
        SetStateAction,
        AssignAction,
        TagsAction,
        !closed && DuplicateAction,
        !closed && CloseAction,
        hasSupport() && EscalateAction,
      ].filter(Boolean)}
    />
  );
};
