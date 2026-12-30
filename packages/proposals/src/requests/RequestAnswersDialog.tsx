import { useQuery, useQueryClient } from '@tanstack/react-query';
import arrayMutators from 'final-form-arrays';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import { formDataOptions } from 'waldur-api-client';
import { SubmitButton } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  proposalProposalsResourceSubmitAnswers,
  proposalProposalsResourceUploadAnswerFile,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import {
  AlertItem,
  CloseDialogButton,
  LoadingErred,
  ModalDialog,
  useModal,
} from 'waldur-ui';

import { toAnswerFileUploader } from '../stepForm/answerFileUploader';
import {
  answerSubmitErrors,
  checklistInitialValues,
  ChecklistQuestions,
} from '../stepForm/StepChecklistForm';

import { BlockSpinner } from './BlockSpinner';
import {
  fetchRequestChecklist,
  invalidateRequestAnswers,
  missingRequestAnswers,
  requestAnswersToSend,
  requestChecklistKey,
} from './requestAnswers';
import { missingAnswersReason } from './RequestQuestionsPage';

const ARRAY_MUTATORS = { ...arrayMutators };

export interface RequestAnswersDialogProps {
  resolve: {
    proposalUuid: string;
    requestUuid: string;
    /** The offering the request is for, in the title. */
    offeringName?: string;
    refetch?(): void;
  };
}

/**
 * The questions a saved request's offering asks, answered on their own: for
 * a request made from a call's resource template, which has no wizard of its
 * own to carry them.
 */
export const RequestAnswersDialog: FC<RequestAnswersDialogProps> = ({
  resolve: { proposalUuid, requestUuid, offeringName, refetch },
}) => {
  const queryClient = useQueryClient();
  const { closeDialog } = useModal();
  const { showSuccess } = useNotify();
  const {
    data,
    isLoading,
    error,
    refetch: reload,
  } = useQuery({
    queryKey: requestChecklistKey(proposalUuid, requestUuid),
    queryFn: () => fetchRequestChecklist(proposalUuid, requestUuid),
    refetchOnWindowFocus: false,
    // Read once for the dialog: its answers are the form's first values.
    staleTime: Infinity,
  });
  const questions = useMemo(() => data?.questions ?? [], [data]);
  const initialValues = useMemo(
    () => checklistInitialValues(questions),
    [questions],
  );

  const uploadFile = useMemo(
    () =>
      toAnswerFileUploader((body) =>
        proposalProposalsResourceUploadAnswerFile({
          path: { uuid: proposalUuid, obj_uuid: requestUuid },
          body,
          ...formDataOptions,
        }),
      ),
    [proposalUuid, requestUuid],
  );

  const submit = async (values: Record<string, unknown>) => {
    const answers = requestAnswersToSend(
      values,
      questions as any,
      initialValues,
    );
    try {
      if (answers.length) {
        await proposalProposalsResourceSubmitAnswers({
          path: { uuid: proposalUuid, obj_uuid: requestUuid },
          body: answers as any,
        });
      }
    } catch (submitError) {
      return answerSubmitErrors(submitError, answers);
    }
    await invalidateRequestAnswers(queryClient, proposalUuid);
    refetch?.();
    showSuccess(translate('The answers have been saved.'));
    closeDialog();
    return undefined;
  };

  const title = offeringName
    ? translate('Request details: {offering}', { offering: offeringName })
    : translate('Request details');

  if (isLoading) {
    return (
      <ModalDialog title={title}>
        <BlockSpinner />
      </ModalDialog>
    );
  }
  if (error || !data) {
    return (
      <ModalDialog title={title}>
        <LoadingErred
          message={translate('Unable to load the questions of the request.')}
          loadData={reload}
        />
      </ModalDialog>
    );
  }

  return (
    <Form
      onSubmit={submit}
      initialValues={initialValues}
      mutators={ARRAY_MUTATORS}
    >
      {({ handleSubmit, values, submitting, submitError }) => {
        const missing = missingRequestAnswers(questions, values);
        return (
          <form onSubmit={handleSubmit} noValidate>
            <ModalDialog
              title={title}
              footer={
                <>
                  <CloseDialogButton />
                  <SubmitButton
                    submitting={submitting}
                    disabled={missing.length > 0}
                    disabledReason={missingAnswersReason(missing)}
                    label={translate('Save')}
                  />
                </>
              }
            >
              <ChecklistQuestions
                questions={questions}
                values={values}
                canEdit
                uploadFile={uploadFile}
              />
              {submitError && (
                <AlertItem
                  variant="error"
                  type="floating"
                  className="mt-3"
                  title={submitError}
                />
              )}
            </ModalDialog>
          </form>
        );
      }}
    </Form>
  );
};
