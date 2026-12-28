import { DownloadSimpleIcon } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import { Form } from 'react-final-form';
import {
  AssignmentImportResponse,
  AssignmentImportRow,
  proposalProtectedCallsImportAssignments,
} from 'waldur-js-client';

import { AlertItem, Badge, BadgeProps, BaseButton } from 'waldur-ui';

import { required } from '@/core/validators';
import {
  BooleanGroup,
  FileUploadGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
} from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { importSubmissionErrors } from '@/proposals/round/ranking/ImportRankingDialog';
import { Call } from '@/proposals/types';
import saveAsCsv from '@/table/exporters/csv';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import { withoutOverrideHint } from './workloadLimit';

interface ImportAssignmentsFormValues {
  round?: string;
  file?: File | null;
  manager_notes?: string;
  override_workload_limit?: boolean;
}

interface ImportAssignmentsDialogProps {
  resolve: {
    call: Pick<Call, 'uuid' | 'rounds'>;
    refetch(): void;
  };
}

type RowStatus = AssignmentImportRow['status'];

const STATUS_VARIANTS: Record<RowStatus, BadgeProps['variant']> = {
  ready: 'success',
  created: 'success',
  coi_blocked: 'warning',
  skipped: 'neutral',
  error: 'danger',
};

const getStatusLabel = (status: RowStatus): string =>
  ({
    ready: translate('Ready'),
    created: translate('Created'),
    coi_blocked: translate('Blocked by a conflict of interest'),
    skipped: translate('Skipped'),
    error: translate('Not assigned'),
  })[status] ?? status;

/** What the file looks like: a reviewer may stand on several rows. */
const downloadSample = () =>
  saveAsCsv('reviewer_assignments', [
    ['proposal_slug', 'reviewer_email'],
    ['CALL-001', 'first.reviewer@example.com'],
    ['CALL-002', 'first.reviewer@example.com'],
    ['CALL-002', 'second.reviewer@example.com'],
  ]);

const getColumns = (): Column<AssignmentImportRow>[] => [
  { title: translate('Line'), render: ({ row }) => <>{row.row}</> },
  {
    title: translate('Proposal'),
    render: ({ row }) => (
      <>
        {renderFieldOrDash(
          [row.proposal_slug, row.proposal_name].filter(Boolean).join(': '),
        )}
      </>
    ),
  },
  {
    title: translate('Reviewer'),
    render: ({ row }) => <>{renderFieldOrDash(row.reviewer_email)}</>,
  },
  {
    title: translate('Status'),
    render: ({ row }) => (
      <Badge variant={STATUS_VARIANTS[row.status]} shape="pill" tone="outline">
        {getStatusLabel(row.status)}
      </Badge>
    ),
  },
  {
    title: translate('Reason'),
    render: ({ row }) => (
      <>{renderFieldOrDash(withoutOverrideHint(row.reason))}</>
    ),
  },
];

const TOTALS: RowStatus[] = [
  'ready',
  'created',
  'coi_blocked',
  'skipped',
  'error',
];

/** What each row of the file does, or did once the batches were created. */
const ImportResult: FC<{ result: AssignmentImportResponse }> = ({ result }) => {
  const columns = useMemo(getColumns, []);
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-3" data-testid="import-totals">
        {TOTALS.filter((status) => result.totals[status] > 0).map((status) => (
          <Badge
            key={status}
            variant={STATUS_VARIANTS[status]}
            shape="pill"
            tone="outline"
          >
            {getStatusLabel(status)}: {result.totals[status]}
          </Badge>
        ))}
      </div>
      <div className="max-h-96 overflow-y-auto">
        <SimpleTable<AssignmentImportRow>
          columns={columns}
          rows={result.rows}
          rowKey="row"
        />
      </div>
    </>
  );
};

/**
 * Assigns the proposals of a round to reviewers from a CSV file. The file is
 * checked first, changing nothing; the same file then creates the draft
 * batches, which are sent from the batch list like any other.
 */
export const ImportAssignmentsDialog: FC<ImportAssignmentsDialogProps> = ({
  resolve: { call, refetch },
}) => {
  const queryClient = useQueryClient();
  // What was sent last: the batches are created from it, and Back returns to
  // it, to turn on the override, say.
  const [sent, setSent] = useState<ImportAssignmentsFormValues>();
  const [result, setResult] = useState<AssignmentImportResponse>();
  const roundOptions = useMemo(
    () =>
      // Earliest first, as the rounds follow each other.
      [...(call.rounds ?? [])]
        .sort((a, b) => a.start_time.localeCompare(b.start_time))
        .map((round) => ({ value: round.uuid, label: round.name })),
    [call.rounds],
  );

  const initialValues = useMemo(
    () =>
      sent ??
      (roundOptions.length === 1
        ? { round: roundOptions[0].value }
        : undefined),
    [sent, roundOptions],
  );

  const send = (values: ImportAssignmentsFormValues, dryRun: boolean) =>
    proposalProtectedCallsImportAssignments({
      path: { uuid: call.uuid },
      body: {
        round: values.round,
        file: values.file,
        dry_run: dryRun,
        override_workload_limit: Boolean(values.override_workload_limit),
        ...(values.manager_notes
          ? { manager_notes: values.manager_notes }
          : {}),
      },
    }).then((response) => response.data);

  const check = useManagedMutation<
    AssignmentImportResponse,
    any,
    ImportAssignmentsFormValues
  >({
    mutationFn: (values) => send(values, true),
    errorMessage: translate('Unable to check the file.'),
    closeModal: false,
    onSuccess: (response, values) => {
      setSent(values);
      setResult(response);
    },
  });

  const create = useManagedMutation<
    AssignmentImportResponse,
    any,
    ImportAssignmentsFormValues
  >({
    mutationFn: (values) => send(values, false),
    successMessage: translate('Draft batches have been created.'),
    errorMessage: translate('Unable to create the batches.'),
    closeModal: false,
    // The rows are judged again when they are applied: show what was done.
    onSuccess: (response) => {
      setResult(response);
      refetch();
      queryClient.invalidateQueries({ queryKey: ['AssignmentBatchesTable'] });
    },
  });

  if (result) {
    const assignable = result.totals.ready + result.totals.coi_blocked;
    return (
      <ModalDialog
        title={
          result.dry_run
            ? translate('Check the assignments')
            : translate('Assignments imported')
        }
        subtitle={
          result.dry_run
            ? translate(
                'Nothing has been created yet. Rows that are skipped or not assigned are left out.',
              )
            : translate(
                'The batches are drafts: send them from the batch list when they are ready.',
              )
        }
        footer={
          result.dry_run ? (
            <>
              <BaseButton
                variant="tertiary"
                size="lg"
                label={translate('Back')}
                disabled={create.isPending}
                disabledReason={translate('The batches are being created.')}
                onClick={() => setResult(undefined)}
              />
              <BaseButton
                variant="primary"
                size="lg"
                label={translate('Create batches')}
                pending={create.isPending}
                disabled={!assignable}
                disabledReason={translate('No row can be assigned.')}
                onClick={() => create.mutate(sent)}
              />
            </>
          ) : (
            <CloseDialogButton variant="primary" label={translate('Close')} />
          )
        }
      >
        <ImportResult result={result} />
      </ModalDialog>
    );
  }

  return (
    <Form<ImportAssignmentsFormValues>
      initialValues={initialValues}
      onSubmit={(values) =>
        check
          .mutateAsync(values)
          // The notification says it too; the dialog stays open with the
          // reason beside the file.
          .then(() => undefined)
          .catch((error) => importSubmissionErrors(error))
      }
      render={({
        handleSubmit,
        submitting,
        hasValidationErrors,
        submitError,
        dirtySinceLastSubmit,
      }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Import assignments from CSV')}
            subtitle={translate(
              'One row per proposal and reviewer, with a header row: reviewer_email, and proposal_slug or proposal_uuid. UTF-8, at most 1 MB.',
            )}
            footer={
              <>
                <CloseDialogButton variant="tertiary" />
                <SubmitButton
                  submitting={submitting}
                  disabled={hasValidationErrors}
                  label={translate('Check the file')}
                />
              </>
            }
          >
            {submitError && !dirtySinceLastSubmit && (
              <AlertItem variant="error" title={submitError} className="mb-3" />
            )}
            <SelectGroup
              name="round"
              label={translate('Round')}
              required
              validate={required}
              options={roundOptions}
              simpleValue
            />
            <FileUploadGroup
              name="file"
              label={translate('CSV file')}
              required
              validate={required}
              accept=".csv,text/csv"
              showFileName
              buttonLabel={translate('Browse')}
              variant="tertiary"
            />
            <BaseButton
              variant="text-primary"
              size="sm"
              className="mb-4"
              label={translate('Download a sample file')}
              iconNode={<DownloadSimpleIcon weight="bold" />}
              onClick={downloadSample}
            />
            <StringGroup
              name="manager_notes"
              label={translate('Notes')}
              description={translate(
                'Optional. The reviewer sees the notes once the batch is sent, in the email too.',
              )}
            />
            <BooleanGroup
              name="override_workload_limit"
              label={translate("Assign above reviewers' workload limit")}
              description={translate(
                'Reviewers may get more open assignments than their limit. The override is recorded as an event.',
              )}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
