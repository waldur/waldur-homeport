import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import { Form } from 'react-final-form';
import {
  ExtendContributionsResponse,
  ExtendedContribution,
  Proposal,
  proposalProposalsContributionsList,
  proposalProtectedCallsExtendContributions,
  proposalProtectedCallsWorkflowStepsList,
  StepContribution,
} from 'waldur-js-client';

import { AlertItem, BaseButton, Card } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { required } from '@/core/validators';
import { DateTimeGroup, SelectGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import {
  hasDeadlineToExtend,
  validateNewDeadline,
} from '../proposal/contributions/contributionDeadlines';
import { proposalContributionsKey } from '../proposal/contributions/queries';
import { proposalWorkflowStatesKey } from '../workflow/queries';

/** Contributions are read proposal by proposal: past this many proposals
 *  the dialog does not read them at all. */
const MAX_PROPOSALS = 200;

/** The backend extends at most this many contributions in one request. One
 *  evaluator can hold several slots on a proposal, so the limit is checked on
 *  the chosen evaluator's contributions, not on the proposals. */
const MAX_CONTRIBUTIONS = 200;

const overCapMessage = (evaluator: Evaluator) =>
  translate(
    '{name} has {count} contributions on the selected proposals; at most {max} are extended at once. Select fewer proposals.',
    {
      name: evaluator.label,
      count: evaluator.contributions.length,
      max: MAX_CONTRIBUTIONS,
    },
  );

const isOverCap = (evaluator: Evaluator | undefined) =>
  Boolean(evaluator && evaluator.contributions.length > MAX_CONTRIBUTIONS);

/** Contributions are listed per proposal: this many proposals at a time. */
const READ_CHUNK = 10;

type SelectedProposal = Pick<Proposal, 'uuid' | 'name'>;

type ContributionRow = StepContribution & { proposal: SelectedProposal };

interface Evaluator {
  value: string;
  label: string;
  contributions: ContributionRow[];
}

interface FormValues {
  evaluator: Evaluator;
  due_at: string;
  /** Not a field: holds the error of an evaluator over the request limit. */
  contribution_uuids?: never;
}

interface ExtendContributionsDialogProps {
  resolve: {
    callUuid: string;
    proposals: SelectedProposal[];
    refetch?(): void;
  };
}

const readContributions = async (proposals: SelectedProposal[]) => {
  const rows: ContributionRow[] = [];
  for (let start = 0; start < proposals.length; start += READ_CHUNK) {
    const lists = await Promise.all(
      proposals.slice(start, start + READ_CHUNK).map((proposal) =>
        proposalProposalsContributionsList({
          path: { uuid: proposal.uuid },
        }).then(({ data }) => data.map((row) => ({ ...row, proposal }))),
      ),
    );
    rows.push(...lists.flat());
  }
  return rows;
};

/** The people, and the offerings, with work whose deadline can be moved. */
const groupByEvaluator = (rows: ContributionRow[]): Evaluator[] => {
  const evaluators = new Map<string, Evaluator>();
  for (const row of rows.filter(hasDeadlineToExtend)) {
    const value = row.is_per_offering
      ? row.offering_uuid
      : row.contributor_uuid;
    const label = row.is_per_offering
      ? row.offering_name
      : row.contributor_full_name;
    if (!value) continue;
    const evaluator = evaluators.get(value) ?? {
      value,
      label: label || value,
      contributions: [],
    };
    evaluator.contributions.push(row);
    evaluators.set(value, evaluator);
  }
  return [...evaluators.values()].sort((a, b) =>
    a.label.localeCompare(b.label),
  );
};

/** The call's steps an applicant acts in: those are given more time as a
 *  whole, not per contribution, so their slots are no evaluator's. The list
 *  is not paginated: one request returns every step. */
const readApplicantSteps = async (callUuid: string) => {
  const { data } = await proposalProtectedCallsWorkflowStepsList({
    path: { uuid: callUuid },
  });
  return new Set(
    (data ?? [])
      .filter((step) => step.kind === 'applicant_action')
      .map((step) => step.uuid),
  );
};

const readEvaluators = async (
  callUuid: string,
  proposals: SelectedProposal[],
) => {
  const [rows, applicantSteps] = await Promise.all([
    readContributions(proposals),
    readApplicantSteps(callUuid),
  ]);
  return groupByEvaluator(
    rows.filter((row) => !applicantSteps.has(row.call_step_uuid)),
  );
};

/** The earliest step deadline: a date before it extends nothing. A later one
 *  that some step's deadline still passes is refused for that one alone. */
const earliestStepDeadline = (rows: ContributionRow[]) =>
  rows
    .map((row) => row.step_deadline)
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())[0];

const contributionColumns: Column<ContributionRow>[] = [
  {
    title: translate('Proposal'),
    render: ({ row }) => <span>{row.proposal.name}</span>,
  },
  {
    title: translate('Step'),
    render: ({ row }) => (
      <span className="whitespace-nowrap">
        {renderFieldOrDash(row.step_name)}
      </span>
    ),
  },
  {
    title: translate('Current deadline'),
    render: ({ row }) => (
      <span className="whitespace-nowrap">
        {formatDateTime(row.due_at ?? row.step_deadline)}
      </span>
    ),
  },
];

/**
 * Gives one evaluator more time on the selected proposals. The evaluator's
 * other proposals, and the other evaluators of these, keep their deadlines.
 * Each contribution is extended on its own: those refused are listed with
 * the reason.
 */
export const ExtendContributionsDialog: FC<ExtendContributionsDialogProps> = ({
  resolve: { callUuid, proposals, refetch },
}) => {
  const queryClient = useQueryClient();
  const [result, setResult] = useState<ExtendContributionsResponse>();
  const proposalUuids = useMemo(
    () => proposals.map((proposal) => proposal.uuid),
    [proposals],
  );
  const tooMany = proposals.length > MAX_PROPOSALS;
  const {
    data: evaluators,
    isPending: isReading,
    isError,
    refetch: readAgain,
  } = useQuery({
    queryKey: ['ExtendableContributions', callUuid, proposalUuids],
    queryFn: () => readEvaluators(callUuid, proposals),
    enabled: !tooMany,
    // Deadlines and statuses move: each opening reads them anew.
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  const { mutate, isPending } = useManagedMutation<
    ExtendContributionsResponse,
    any,
    FormValues
  >({
    mutationFn: ({ evaluator, due_at }) =>
      proposalProtectedCallsExtendContributions({
        path: { uuid: callUuid },
        body: {
          contribution_uuids: evaluator.contributions.map((row) => row.uuid),
          due_at: new Date(due_at).toISOString(),
        },
      }).then(({ data }) => data),
    closeModal: false,
    errorMessage: translate('Failed to extend deadline.'),
    onSuccess: (data, { evaluator }) => {
      setResult(data);
      if (!data.extended_count) return;
      new Set(evaluator.contributions.map((row) => row.proposal.uuid)).forEach(
        (uuid) => {
          queryClient.invalidateQueries({
            queryKey: proposalContributionsKey(uuid),
          });
          queryClient.invalidateQueries({
            queryKey: proposalWorkflowStatesKey(uuid),
          });
        },
      );
      refetch?.();
    },
  });

  const title = translate('Extend deadline');

  if (tooMany) {
    return (
      <ModalDialog title={title} footer={<CloseDialogButton />}>
        <p className="mb-0">
          {translate(
            'Deadlines are extended on at most {max} proposals at once. Select fewer, or filter the list first.',
            { max: MAX_PROPOSALS },
          )}
        </p>
      </ModalDialog>
    );
  }

  if (isReading) {
    return (
      <ModalDialog title={title} footer={<CloseDialogButton />}>
        <LoadingSpinner />
      </ModalDialog>
    );
  }

  if (isError) {
    return (
      <ModalDialog
        title={title}
        footer={
          <>
            <CloseDialogButton variant="tertiary" />
            <BaseButton
              variant="primary"
              label={translate('Try again')}
              onClick={() => readAgain()}
            />
          </>
        }
      >
        <p className="mb-0">
          {translate('Unable to read who evaluates the selected proposals.')}
        </p>
      </ModalDialog>
    );
  }

  if (!evaluators.length) {
    return (
      <ModalDialog title={title} footer={<CloseDialogButton />}>
        <p className="mb-0">
          {translate(
            'None of the selected proposals has an open contribution with a deadline.',
          )}
        </p>
      </ModalDialog>
    );
  }

  if (result) {
    return (
      <ModalDialog
        title={title}
        footer={<CloseDialogButton label={translate('Done')} />}
      >
        <ExtensionResults result={result} />
      </ModalDialog>
    );
  }

  return (
    <Form<FormValues>
      onSubmit={(values) => mutate(values)}
      validate={({ evaluator, due_at }) => ({
        evaluator: required(evaluator),
        due_at: validateNewDeadline(
          evaluator && earliestStepDeadline(evaluator.contributions),
        )(due_at),
        contribution_uuids: isOverCap(evaluator)
          ? overCapMessage(evaluator)
          : undefined,
      })}
      initialValues={
        evaluators.length === 1 ? { evaluator: evaluators[0] } : undefined
      }
    >
      {({ handleSubmit, invalid, values }) => {
        const rows = values.evaluator?.contributions ?? [];
        return (
          <form onSubmit={handleSubmit}>
            <ModalDialog
              title={title}
              subtitle={translate(
                'One evaluator gets more time on the selected proposals. Their other proposals and the other evaluators keep their deadlines.',
              )}
              footer={
                <>
                  <CloseDialogButton variant="tertiary" disabled={isPending} />
                  <SubmitButton
                    submitting={isPending}
                    disabled={invalid}
                    label={translate('Save')}
                  />
                </>
              }
            >
              <SelectGroup
                name="evaluator"
                label={translate('Evaluator')}
                placeholder={translate('Select evaluator...')}
                options={evaluators}
                isClearable={false}
                required
              />
              {isOverCap(values.evaluator) && (
                <AlertItem
                  type="floating"
                  variant="error"
                  className="mb-5"
                  data-testid="over-cap"
                  title={overCapMessage(values.evaluator)}
                />
              )}
              <DateTimeGroup
                name="due_at"
                label={translate('New deadline')}
                required
                minDate="today"
                placeholder={translate('Select date and time...')}
                spaceless={!rows.length}
              />
              {rows.length > 0 && (
                <Card variant="table" bordered>
                  <div
                    className="max-h-72 overflow-y-auto"
                    data-testid="extended-contributions"
                  >
                    <SimpleTable<ContributionRow>
                      columns={contributionColumns}
                      rows={rows}
                    />
                  </div>
                </Card>
              )}
            </ModalDialog>
          </form>
        );
      }}
    </Form>
  );
};

const refusalColumns: Column<ExtendedContribution>[] = [
  {
    title: translate('Proposal'),
    render: ({ row }) => <span>{renderFieldOrDash(row.proposal_name)}</span>,
  },
  {
    title: translate('Reason'),
    render: ({ row }) => <span>{row.detail}</span>,
  },
];

const ExtensionResults: FC<{ result: ExtendContributionsResponse }> = ({
  result,
}) => (
  <div className="flex flex-col gap-3">
    {result.extended_count > 0 && (
      <AlertItem
        type="floating"
        variant="success"
        title={translate('Extended: {count}', { count: result.extended_count })}
      />
    )}
    {result.refused_count > 0 && (
      <AlertItem
        type="floating"
        variant="error"
        title={translate('Refused: {count}', { count: result.refused_count })}
        body={
          <div
            className="max-h-72 overflow-y-auto"
            data-testid="refused-contributions"
          >
            <SimpleTable<ExtendedContribution>
              columns={refusalColumns}
              rows={result.results.filter((row) => row.status === 'refused')}
            />
          </div>
        }
      />
    )}
  </div>
);
