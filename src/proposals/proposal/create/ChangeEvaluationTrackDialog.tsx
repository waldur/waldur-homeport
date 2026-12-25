import { FC } from 'react';
import { Form } from 'react-final-form';
import {
  EvaluationTrack,
  proposalProposalsSetEvaluationTrack,
} from 'waldur-js-client';

import { SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Proposal } from '@/proposals/types';
import { EvaluationTrackGroup } from '@/proposals/workflow/EvaluationTrackGroup';
import { proposalWorkflowStatesKey } from '@/proposals/workflow/queries';

interface ChangeEvaluationTrackDialogProps {
  resolve: {
    proposal: Proposal;
    tracks: EvaluationTrack[];
    refetch?(): void;
  };
}

interface FormValues {
  track: string;
  reason: string;
}

const requireReason = (value: string | undefined) =>
  value?.trim() ? undefined : translate('Say why the track changes.');

/**
 * Moves a proposal to another evaluation track, for the call's managers,
 * while the stage after the check that assigned it runs. The backend refuses
 * once work the new track leaves out has been submitted.
 */
export const ChangeEvaluationTrackDialog: FC<
  ChangeEvaluationTrackDialogProps
> = ({ resolve: { proposal, tracks, refetch } }) => {
  const change = useManagedMutation<any, any, FormValues>({
    mutationFn: (values) =>
      proposalProposalsSetEvaluationTrack({
        path: { uuid: proposal.uuid },
        body: { track: values.track, reason: values.reason.trim() },
      }),
    successMessage: translate('The evaluation track has been changed.'),
    errorMessage: translate('Unable to change the evaluation track.'),
    refetch,
    invalidateQueries: [{ queryKey: proposalWorkflowStatesKey(proposal.uuid) }],
  });

  return (
    <Form<FormValues>
      initialValues={{ track: proposal.evaluation_track ?? undefined }}
      onSubmit={(values) => change.mutateAsync(values)}
      render={({ handleSubmit, submitting, values }) => {
        const same = values.track === proposal.evaluation_track;
        return (
          <form onSubmit={handleSubmit}>
            <ModalDialog
              title={translate('Change evaluation track')}
              subtitle={translate(
                'Steps the new track leaves out are skipped, and reviews still being written on them are closed. Steps it adds start. Not possible once an evaluation that would be dropped has been submitted. The applicant is not told.',
              )}
              footer={
                <>
                  <CloseDialogButton variant="tertiary" />
                  <SubmitButton
                    submitting={submitting}
                    disabled={same}
                    disabledReason={translate('Pick another track first.')}
                    label={translate('Change track')}
                  />
                </>
              }
            >
              <EvaluationTrackGroup name="track" tracks={tracks} />
              <TextGroup
                name="reason"
                maxLength={1000}
                label={translate('Reason')}
                description={translate(
                  'Recorded on the proposal, for the call team only.',
                )}
                validate={requireReason}
                required
              />
            </ModalDialog>
          </form>
        );
      }}
    />
  );
};
