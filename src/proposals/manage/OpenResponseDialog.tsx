import { useQueryClient } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';

import { Badge, Card } from 'waldur-ui';

import { required } from '@/core/validators';
import { DateTimeGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import { proposalWorkflowStatesKey } from '../workflow/queries';

import {
  openResponse,
  OpenResponseResult,
  ResponseSteps,
  SelectedProposal,
} from './openResponse';

const DEFAULT_DAYS = 7;

interface OpenResponseValues {
  due_at: string | Date;
}

interface OpenResponseDialogProps {
  resolve: {
    callUuid: string;
    steps: ResponseSteps;
    proposals: SelectedProposal[];
    refetch?(): void;
  };
}

const validateDueAt = (value: string | Date) =>
  required(value) ||
  (new Date(value) <= new Date()
    ? translate('The deadline must be in the future.')
    : undefined);

/** Each selected proposal, whether its response was opened, and why not. */
const OpenResponseResults: FC<{
  results: OpenResponseResult[];
  proposals: SelectedProposal[];
  responseName: string;
}> = ({ results, proposals, responseName }) => {
  const columns = useMemo<Column<OpenResponseResult>[]>(() => {
    // A refusal may come back without the name; the selection has it.
    const names = new Map(proposals.map(({ uuid, name }) => [uuid, name]));
    // Steps running side by side come as one name, joined by " · ".
    const isOpened = (row: OpenResponseResult) =>
      row.status === 'decided' &&
      row.current_step_name.split(' · ').includes(responseName);
    return [
      {
        title: translate('Proposal'),
        render: ({ row }) => (
          <>{row.proposal_name || names.get(row.proposal_uuid)}</>
        ),
      },
      {
        title: translate('Result'),
        render: ({ row }) =>
          row.status !== 'decided' ? (
            <Badge variant="danger" tone="outline">
              {row.status === 'failed'
                ? translate('Failed')
                : translate('Refused')}
            </Badge>
          ) : isOpened(row) ? (
            <Badge variant="success" tone="outline">
              {translate('Opened')}
            </Badge>
          ) : (
            // The review is done, but the proposal went on to another step or
            // waits for one beside it.
            <Badge variant="warning" tone="outline">
              {translate('Not opened')}
            </Badge>
          ),
      },
      {
        title: translate('Reason'),
        render: ({ row }) => (
          <>{renderFieldOrDash(isOpened(row) ? null : row.detail)}</>
        ),
      },
    ];
  }, [proposals, responseName]);
  return (
    <Card variant="table" bordered className="max-h-96 overflow-auto">
      <SimpleTable<OpenResponseResult> columns={columns} rows={results} />
    </Card>
  );
};

/**
 * A call manager opens the applicants' response to the reviews for a
 * selection of proposals, with a deadline of its own. Proposals left out
 * stay at the review and can be opened later with another deadline.
 */
export const OpenResponseDialog: FC<OpenResponseDialogProps> = ({
  resolve: { callUuid, steps, proposals, refetch },
}) => {
  const queryClient = useQueryClient();
  const open = useManagedMutation<
    OpenResponseResult[],
    any,
    OpenResponseValues
  >({
    mutationFn: (values) =>
      openResponse(
        callUuid,
        steps.review,
        proposals,
        new Date(values.due_at).toISOString(),
      ),
    onSuccess: (results) => {
      results.forEach((result) =>
        queryClient.invalidateQueries({
          queryKey: proposalWorkflowStatesKey(result.proposal_uuid),
        }),
      );
      queryClient.invalidateQueries({
        queryKey: ['BulkDecisionSteps', callUuid],
      });
    },
    errorMessage: translate('Unable to open the response.'),
    refetch,
    closeModal: false,
  });
  const initialValues = useMemo(
    () => ({ due_at: DateTime.now().plus({ days: DEFAULT_DAYS }).toJSDate() }),
    [],
  );
  const title = translate('Open {step}', { step: steps.response.name });

  if (open.data) {
    return (
      <ModalDialog title={title}>
        <OpenResponseResults
          results={open.data}
          proposals={proposals}
          responseName={steps.response.name}
        />
      </ModalDialog>
    );
  }

  return (
    <Form<OpenResponseValues>
      onSubmit={(values) => open.mutate(values)}
      initialValues={initialValues}
    >
      {({ handleSubmit, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={title}
            subtitle={translate(
              'Complete {review} for the selected proposals and ask their applicants to respond by the deadline. Proposals at another step are not changed.',
              { review: steps.review.name },
            )}
            footer={
              <>
                <CloseDialogButton variant="tertiary" />
                <SubmitButton
                  submitting={open.isPending}
                  invalid={invalid}
                  label={translate('Confirm')}
                />
              </>
            }
          >
            <DateTimeGroup
              name="due_at"
              label={translate('Deadline')}
              description={translate('Applies to the selected proposals only.')}
              minDate="today"
              required
              validate={validateDueAt}
            />
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
