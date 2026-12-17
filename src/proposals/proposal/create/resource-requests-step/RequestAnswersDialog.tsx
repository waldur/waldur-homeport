import { useQuery, useQueryClient } from '@tanstack/react-query';
import arrayMutators from 'final-form-arrays';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  proposalProposalsResourceSubmitAnswers,
  proposalProposalsResourceUploadAnswerFile,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { formDataOptions } from '@/core/api';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { toAnswerFileUploader } from '@/proposals/proposal/answerFileUploader';
import {
  answerSubmitErrors,
  checklistInitialValues,
  ChecklistQuestions,
} from '@/proposals/proposal/StepChecklistSection';
import { useNotify } from '@/store/notify';

import {
  fetchRequestChecklist,
  invalidateRequestAnswers,
  missingRequestAnswers,
  requestAnswersToSend,
  requestChecklistKey,
} from './requestAnswers';
import { missingAnswersReason } from './ResourceRequestWizardFormDetailsPage';

const ARRAY_MUTATORS = { ...arrayMutators };

interface RequestAnswersDialogProps {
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
        <LoadingSpinner />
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
