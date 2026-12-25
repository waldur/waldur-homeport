import { FC } from 'react';
import { Form } from 'react-final-form';
import { EvaluationTrack } from 'waldur-js-client';

import { defaultTrack, outcomeTakesTrack } from 'waldur-proposals';

import { required } from '@/core/validators';
import { SelectGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { outcomeLabel } from '@/proposals/workflow/constants';
import { EvaluationTrackGroup } from '@/proposals/workflow/EvaluationTrackGroup';

interface DryRunOutcomeDialogProps {
  resolve: {
    title: string;
    submitLabel: string;
    outcomes: string[];
    /** The evaluation tracks the step gives proposals, if it does. */
    tracks?: EvaluationTrack[];
    continuesOnNegative?: boolean;
    onSubmit(outcome: string, track?: string): void;
  };
}

/**
 * The outcome of a dry run's step or contribution, picked as a real
 * proposal's is (CompleteWorkflowStepDialog): nothing is sent, the path
 * gets one more action.
 */
export const DryRunOutcomeDialog: FC<DryRunOutcomeDialogProps> = ({
  resolve: {
    title,
    submitLabel,
    outcomes,
    tracks,
    continuesOnNegative,
    onSubmit,
  },
}) => {
  const { closeDialog } = useModal();
  return (
    <Form<{ outcome?: string; track?: string }>
      initialValues={{ track: defaultTrack(tracks) }}
      onSubmit={(values) => {
        onSubmit(
          values.outcome,
          outcomeTakesTrack(tracks, values.outcome, continuesOnNegative)
            ? values.track
            : undefined,
        );
        closeDialog();
      }}
    >
      {({ handleSubmit, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={title}
            footer={
              <>
                <CloseDialogButton variant="tertiary" />
                <SubmitButton submitting={false} label={submitLabel} />
              </>
            }
          >
            <SelectGroup
              label={translate('Outcome')}
              name="outcome"
              options={outcomes.map((value) => ({
                value,
                label: outcomeLabel(value),
              }))}
              simpleValue
              required
              validate={required}
              placeholder={translate('Select an outcome...')}
            />
            {outcomeTakesTrack(tracks, values.outcome, continuesOnNegative) && (
              <EvaluationTrackGroup name="track" tracks={tracks} />
            )}
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
