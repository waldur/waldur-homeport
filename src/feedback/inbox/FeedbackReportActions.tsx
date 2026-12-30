import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  CopyIcon,
  DownloadSimpleIcon,
  FlagIcon,
  TagIcon,
} from '@phosphor-icons/react';
import { createContext, FC, useContext } from 'react';
import { useSelector } from 'react-redux';
import { feedbackReportsEscalate } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { hasSupport } from '@/issues/hooks';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { DialogActionItem } from '@/resource/actions/DialogActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { ActionsDropdown, ActionsMenu } from '@/table/ActionsDropdown';
import { isStaff } from '@/workspace/selectors';

import { isReportClosed } from '../labels';
import { FeedbackReport } from '../types';

import { MAX_BULK_DELETE, useDeleteReports } from './DeleteReports';
import { MAX_EXPORT } from './exportReports';
import type { TriageMode } from './TriageDialog';

const TriageDialog = lazyComponent(() =>
  import('./TriageDialog').then((module) => ({
    default: module.TriageDialog,
  })),
);

const ExportReportsDialog = lazyComponent(() =>
  import('./ExportReportsDialog').then((module) => ({
    default: module.ExportReportsDialog,
  })),
);

const ExportAction: FC<{ row: FeedbackReport }> = ({ row }) => (
  <DialogActionItem
    title={translate('Export…')}
    modalComponent={ExportReportsDialog}
    resource={row}
    extraResolve={{ selection: { rows: [row] } }}
    iconNode={<DownloadSimpleIcon weight="bold" />}
  />
);

const triage = (mode: TriageMode, title: string, icon: JSX.Element) => {
  const Action: FC<{ row: FeedbackReport; refetch }> = ({ row, refetch }) => (
    <DialogActionItem
      title={title}
      modalComponent={TriageDialog}
      dialogSize={mode === 'state' ? 'sm' : undefined}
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

const DeleteAction: FC<{
  row: FeedbackReport;
  refetch;
  resetSelection?: () => void;
}> = ({ row, refetch, resetSelection }) => {
  // A deleted report left in the selection would fail the next bulk delete.
  const { mutate, isPending } = useDeleteReports([row], () => {
    refetch();
    resetSelection?.();
  });
  return (
    <RemovalActionItem
      title={translate('Delete')}
      action={mutate}
      disabled={isPending}
      tooltip={isPending ? translate('Deleting…') : undefined}
    />
  );
};

const BulkDeleteItem: FC<{ rows: FeedbackReport[]; refetch }> = ({
  rows,
  refetch,
}) => {
  const { mutate, isPending } = useDeleteReports(rows, refetch);
  const tooMany = rows.length > MAX_BULK_DELETE;
  return (
    <RemovalActionItem
      title={translate('Delete')}
      action={mutate}
      disabled={isPending || tooMany}
      tooltip={
        tooMany
          ? translate('Select at most {max} reports to delete at once.', {
              max: MAX_BULK_DELETE,
            })
          : isPending
            ? translate('Deleting…')
            : undefined
      }
    />
  );
};

export const FeedbackReportActions: FC<{
  row: FeedbackReport;
  refetch;
  resetSelection?: () => void;
}> = ({ row, refetch, resetSelection }) => {
  const closed = isReportClosed(row);
  const staff = useSelector(isStaff);
  return (
    <ActionsDropdown
      row={row}
      refetch={refetch}
      actions={[
        SetStateAction,
        TagsAction,
        !closed && DuplicateAction,
        !closed && CloseAction,
        hasSupport() && EscalateAction,
        staff && ExportAction,
        staff && DeleteAction,
      ].filter(Boolean)}
      data={{ resetSelection }}
    />
  );
};

/** For the selected rows; as in the row menu, a closed report stays closed. */
/**
 * The rows the table shows now. The selection keeps each row as it was when
 * picked, so a flag changed since then (in the expanded row) is read here.
 */
export const LoadedRowsContext = createContext<FeedbackReport[]>([]);

export const FeedbackBulkActions: FC<{ rows: FeedbackReport[]; refetch }> = ({
  rows,
  refetch,
}) => {
  const { openDialog } = useModal();
  const staff = useSelector(isStaff);
  const loaded = useContext(LoadedRowsContext);
  const open = rows.filter((row) => !isReportClosed(row));
  const item = (
    mode: TriageMode,
    title: string,
    iconNode: JSX.Element,
    targets = open,
  ) => (
    <ActionItem
      title={title}
      iconNode={iconNode}
      disabled={!targets.length}
      tooltip={
        targets.length
          ? undefined
          : translate('All of the selected feedback is closed.')
      }
      action={() =>
        openDialog(TriageDialog, {
          resolve: { rows: targets, refetch, mode },
          size: mode === 'state' ? 'sm' : undefined,
        })
      }
    />
  );
  return (
    <ActionsMenu toggle="labeled" side="bottom" variant="primary">
      {item('state', translate('Set state'), <FlagIcon weight="bold" />, rows)}
      {item(
        'duplicate',
        translate('Mark as duplicate'),
        <CopyIcon weight="bold" />,
      )}
      {item(
        'close',
        translate('Close with a reply'),
        <CheckCircleIcon weight="bold" />,
      )}
      {staff && (
        <ActionItem
          title={translate('Export selected…')}
          iconNode={<DownloadSimpleIcon weight="bold" />}
          disabled={rows.length > MAX_EXPORT}
          tooltip={
            rows.length > MAX_EXPORT
              ? translate('Select at most {max} reports to export.', {
                  max: MAX_EXPORT,
                })
              : undefined
          }
          action={() =>
            openDialog(ExportReportsDialog, {
              resolve: {
                selection: {
                  rows: rows.map(
                    (row) =>
                      loaded.find(({ uuid }) => uuid === row.uuid) ?? row,
                  ),
                },
              },
            })
          }
        />
      )}
      {staff && <BulkDeleteItem rows={rows} refetch={refetch} />}
    </ActionsMenu>
  );
};

/** Every report the inbox's filters and search match, as one package. */
export const ExportMatchingButton: FC<{
  filter: Record<string, any>;
  query?: string;
}> = ({ filter, query }) => {
  const { openDialog } = useModal();
  return (
    <BaseButton
      label={translate('Anonymized package')}
      variant="tertiary"
      iconNode={<DownloadSimpleIcon weight="bold" />}
      onClick={() =>
        openDialog(ExportReportsDialog, {
          resolve: {
            selection: { filter: query ? { ...filter, query } : filter },
          },
        })
      }
    />
  );
};
