import { FC, useMemo, useState } from 'react';
import { Form } from 'react-final-form';
import { required, SelectGroup, SubmitButton, TextGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  proposalProposalsSubmitContribution,
  ProposalWorkflowStepInstance,
  StepContribution,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { useManagedMutation } from 'waldur-shell';
import { AlertItem, CloseDialogButton, ModalDialog } from 'waldur-ui';

import { outcomeOptions } from '../outcomes';
import { UnsavedPrefillWarning } from '../stepForm/UnsavedPrefillWarning';
import { ProposalRef } from '../types';
import {
  proposalResourceRowsKey,
  useProposalResourceRows,
} from '../useProposalResourceRows';
import { proposalWorkflowStatesKey } from '../workflow/queries';

import { proposalContributionsKey } from './queries';
import {
  cleanRecommendedLimits,
  getRecommendableComponents,
} from './recommendedAmounts';
import { RecommendedAmountsFields } from './RecommendedAmountsFields';

interface SubmitContributionValues {
  outcome?: string;
  conditions?: string;
  comment?: string;
  recommended_limits?: Record<string, number | string | null>;
}

/**
 * The backend's reason for refusing a submission (400): shown in the dialog,
 * where the contributor can act on it, rather than as a passing toast. The
 * API client puts the response body under `data` and its status alongside.
 */
const refusalReason = (error): string | undefined => {
  const status = error?.response?.status ?? error?.status;
  if (status !== 400) return undefined;
  const detail = (error?.data ?? error)?.detail;
  if (Array.isArray(detail)) return detail.join(' ');
  return typeof detail === 'string' ? detail : undefined;
};

interface SubmitContributionDialogProps {
  resolve: {
    proposal: ProposalRef;
    step: ProposalWorkflowStepInstance;
    contribution: StepContribution;
    title: string;
    refetch?(): void;
  };
}

/**
 * Submit one contribution with what it concludes. On a per-offering step the
 * outcome is accepted, conditionally accepted (with its conditions) or
 * rejected; the last contribution in completes the step.
 */
export const SubmitContributionDialog: FC<SubmitContributionDialogProps> = ({
  resolve,
}) => {
  const { proposal, step, contribution, title, refetch } = resolve;
  const outcomes = step.contribution_outcomes ?? [];
  const options = useMemo(() => outcomeOptions(outcomes), [outcomes]);
  const { showErrorResponse } = useNotify();
  const [refusal, setRefusal] = useState<string>();
  // Null on a step that collects no recommended amounts.
  const collectsAmounts = Boolean(contribution.recommended_limits);
  const requests = useProposalResourceRows(
    collectsAmounts ? proposal.uuid : '',
  );
  const components = useMemo(
    () =>
      getRecommendableComponents(
        requests.data ?? [],
        contribution.requested_offering_uuid,
        contribution.recommendable_components,
      ),
    [
      requests.data,
      contribution.requested_offering_uuid,
      contribution.recommendable_components,
    ],
  );

  const initialValues = useMemo(
    () => ({
      recommended_limits: contribution.recommended_limits ?? undefined,
    }),
    [contribution.recommended_limits],
  );

  const submit = useManagedMutation<any, any, SubmitContributionValues>({
    mutationFn: (values) =>
      proposalProposalsSubmitContribution({
        path: { uuid: proposal.uuid },
        body: {
          contribution_uuid: contribution.uuid,
          outcome: values.outcome ?? '',
          conditions:
            values.outcome === 'conditionally_accepted'
              ? (values.conditions ?? '')
              : '',
          comment: values.comment ?? '',
          // Left out when the requests did not load: there was nothing to fill in.
          ...(collectsAmounts && requests.data
            ? {
                recommended_limits: cleanRecommendedLimits(
                  values.recommended_limits,
                ),
              }
            : {}),
        },
      }),
    successMessage: translate('Contribution submitted.'),
    onMutate: () => setRefusal(undefined),
    onError: (error) => {
      const reason = refusalReason(error);
      if (reason) {
        setRefusal(reason);
      } else {
        showErrorResponse(
          error,
          translate('Unable to submit the contribution.'),
        );
      }
    },
    refetch,
    invalidateQueries: [
      { queryKey: proposalContributionsKey(proposal.uuid) },
      { queryKey: proposalWorkflowStatesKey(proposal.uuid) },
      ...(collectsAmounts
        ? [{ queryKey: proposalResourceRowsKey(proposal.uuid) }]
        : []),
    ],
  });

  return (
    <Form<SubmitContributionValues>
      onSubmit={(values) => submit.mutate(values)}
      // Starts from what the contribution holds now. Reopening clears its
      // recommendation, so a reopened one starts empty.
      initialValues={initialValues}
    >
      {({ handleSubmit, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Submit contribution: {name}', { name: title })}
            // What the call asks of the team, where they act on it.
            subtitle={step.step_description || undefined}
            footer={
              <>
                <CloseDialogButton variant="tertiary" />
                <SubmitButton
                  submitting={submit.isPending}
                  disabled={requests.isLoading}
                  label={translate('Submit')}
                />
              </>
            }
          >
            <UnsavedPrefillWarning
              proposalUuid={proposal.uuid}
              step={step}
              contributionUuid={contribution.uuid}
            />
            {step.can_suggest_reviewers && (
              <AlertItem
                variant="info"
                type="floating"
                className="mb-4"
                title={translate(
                  'Suggest reviewers before you submit: once your contribution is submitted, you cannot suggest more.',
                )}
              />
            )}
            {refusal && (
              <AlertItem
                variant="error"
                type="floating"
                className="mb-4"
                title={translate('The contribution cannot be submitted yet')}
                body={refusal}
              />
            )}
            {options.length > 0 && (
              <SelectGroup
                label={translate('Outcome')}
                name="outcome"
                options={options}
                simpleValue
                required
                validate={required}
                placeholder={translate('Select an outcome...')}
              />
            )}
            {values.outcome === 'conditionally_accepted' && (
              <TextGroup
                name="conditions"
                label={translate('Conditions')}
                required
                validate={required}
                maxLength={2000}
                placeholder={translate(
                  'The conditions under which the offering can serve the proposal',
                )}
              />
            )}
            {requests.isError && (
              <AlertItem
                variant="warning"
                type="floating"
                className="mb-4"
                title={translate('Unable to load the requested amounts.')}
              />
            )}
            {components.length > 0 && (
              <RecommendedAmountsFields components={components} />
            )}
            <TextGroup
              name="comment"
              label={translate('Comment')}
              maxLength={2000}
              placeholder={translate('Optional explanation')}
            />
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
