import { useQueryClient } from '@tanstack/react-query';
import arrayMutators from 'final-form-arrays';
import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { Form, FormRenderProps } from 'react-final-form';
import { SubmitButton } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  CallWorkflowStep,
  PatchedCallWorkflowStepRequest,
  proposalProtectedCallsWorkflowStepsPartialUpdate,
  StepKind,
} from 'waldur-js-client';
import type { ProtectedCall as Call } from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { useManagedMutation } from 'waldur-shell';
import { AlertItem, BaseButton } from 'waldur-ui';
import { LoadingSpinner } from 'waldur-ui';
import { CloseDialogButton } from 'waldur-ui';
import { ModalDialog } from 'waldur-ui';

import { replacedStepFormMessage } from '../callForms/formUse';
import { useConfirmReplaceForm } from '../callForms/useConfirmReplaceForm';
import { findKind, kindHasField, stepName } from '../workflow/constants';
import {
  callWorkflowStepsKey,
  fetchCallWorkflowSteps,
  useWorkflowStepKinds,
} from '../workflow/queries';
import {
  callWorkflowCheckKey,
  callWorkflowDescriptionKey,
  callWorkflowHistoryKey,
} from '../workflow-description/queries';

import { copyFormToStep } from './copyStepForm';
import { StepCheckPage } from './StepCheckPage';
import {
  allocationDecisionLockedReason,
  buildStepBody,
  fieldFormName,
  OfferedStepForm,
  StepFormPage,
  stepFormPages,
  stepFormToCopy,
  StepFormValues,
  stepFormValues,
  stepSubmissionErrors,
} from './stepForm';
import {
  StepFormBackButton,
  StepFormNextButton,
  StepFormPageIndicator,
  submitShowingErrors,
  useStepFormPage,
} from './StepFormWizard';
import { useStepForms } from './useStepForms';
import { WorkflowStepFormFields } from './WorkflowStepFormFields';

interface Props {
  resolve: {
    call: Call;
    step: CallWorkflowStep;
    refetch?(): void;
    /** The page the dialog opens on, such as the one holding a field. */
    initialPage?: StepFormPage;
    /** A field to focus on that page: the one a check finding names. */
    initialField?: string;
  };
}

const FORM_MUTATORS = { ...arrayMutators };

interface StepConfigFormProps {
  kind: StepKind | undefined;
  call: Call;
  step: CallWorkflowStep;
  isLoading: boolean;
  showEnableSwitch: boolean;
  initialPage?: StepFormPage;
  initialField?: string;
}

/**
 * Focus the control of ``field`` once the dialog shows it, and bring it into
 * view: a check finding opens the dialog on the field that fixes it.
 */
const useFocusField = (field: string | undefined) => {
  useEffect(() => {
    if (!field) return;
    const name = fieldFormName(field);
    const timer = window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(
        `.step-form-dialog-body [name="${name}"]`,
      );
      if (!target) return;
      const input = 'input:not([type="hidden"]), select, textarea';
      const parent = target.parentElement;
      // A select keeps its value in a hidden input beside its control, a
      // multiple select one wrapper further in; a switch is a button.
      const control = target.matches(input)
        ? target
        : (parent?.querySelector<HTMLElement>(input) ??
          parent?.parentElement?.querySelector<HTMLElement>(
            'input[role="combobox"]',
          ) ??
          parent?.querySelector<HTMLElement>('button'));
      (control ?? target).scrollIntoView?.({ block: 'center' });
      (control ?? target).focus?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [field]);
};

/**
 * The step's settings a page at a time. Save is on every page: a call
 * manager often comes to change one field.
 */
const StepConfigForm: FC<
  FormRenderProps<StepFormValues> & StepConfigFormProps
> = ({
  handleSubmit,
  form,
  submitting,
  pristine,
  values,
  submitError,
  dirtySinceLastSubmit,
  kind,
  call,
  step,
  isLoading,
  showEnableSwitch,
  initialPage,
  initialField,
}) => {
  useFocusField(isLoading ? undefined : initialField);
  const pages = stepFormPages(kind, values, {
    showEnableSwitch,
    withCheck: true,
  });
  const { page, setPage, isFirst, isLast, goBack, goNext } = useStepFormPage(
    pages,
    initialPage,
  );
  // A page opened from the Check page's Change link goes back to it.
  const [returnToCheck, setReturnToCheck] = useState(false);
  const selectPage = useCallback(
    (next: StepFormPage) => {
      setReturnToCheck(false);
      setPage(next);
    },
    [setPage],
  );
  return (
    <form
      onSubmit={(event) =>
        submitShowingErrors(event, handleSubmit, form, pages, setPage)
      }
    >
      <ModalDialog
        title={translate('Configure step: {name}', {
          name: stepName(step),
        })}
        subtitle={kind?.name}
        extra={
          <StepFormPageIndicator
            pages={pages}
            page={page}
            onSelect={selectPage}
          />
        }
        extraClassName="py-0"
        bodyClassName="step-form-dialog-body"
        footer={
          <>
            <StepFormBackButton isFirst={isFirst} goBack={goBack} />
            <CloseDialogButton />
            {returnToCheck && page !== 'check' ? (
              <BaseButton
                variant="secondary"
                size="lg"
                className="min-w-dialog-action"
                label={translate('Back to check')}
                onClick={() => selectPage('check')}
              />
            ) : (
              <StepFormNextButton isLast={isLast} goNext={goNext} />
            )}
            <SubmitButton
              disabled={pristine}
              disabledReason={
                pristine
                  ? translate('Change a value to enable saving.')
                  : undefined
              }
              submitting={submitting}
              label={translate('Save')}
            />
          </>
        }
      >
        {submitError && !dirtySinceLastSubmit && (
          <AlertItem variant="error" title={submitError} className="mb-3" />
        )}
        {isLoading ? (
          <div className="mb-4 text-center">
            <LoadingSpinner className="size-7 text-brand" />
          </div>
        ) : (
          <>
            {page === 'check' && (
              <StepCheckPage
                pages={pages}
                kind={kind}
                values={values}
                callUuid={call.uuid}
                step={step}
                showEnableSwitch={showEnableSwitch}
                onChange={(target) => {
                  setPage(target);
                  setReturnToCheck(true);
                }}
              />
            )}
            <WorkflowStepFormFields
              kind={kind}
              values={values}
              pages={pages}
              page={page}
              callUuid={call.uuid}
              reviewsHiddenFromApplicants={!call.reviews_visible_to_submitters}
              customerUuid={call.customer_uuid}
              step={step}
              showEnableSwitch={showEnableSwitch}
              allocationDecisionLockedReason={allocationDecisionLockedReason(
                call,
              )}
            />
          </>
        )}
      </ModalDialog>
    </form>
  );
};

/**
 * Configures one call step: its name, and the fields its kind is configured
 * with. The kind itself is fixed once the step exists.
 */
export const WorkflowStepConfigDialog: FC<Props> = ({ resolve }) => {
  const { call, step, refetch, initialPage, initialField } = resolve;
  const { data: kinds, isLoading } = useWorkflowStepKinds();
  const kind = findKind(kinds, step.kind);
  const { showErrorResponse } = useNotify();
  // The allocation decision always runs and the backend refuses to disable
  // it, so it gets no switch -- the padlock on its row says as much.
  const showEnableSwitch = !step.is_mandatory;

  const initialValues = useMemo(() => stepFormValues(step), [step]);

  const queryClient = useQueryClient();

  const { data: forms } = useStepForms(
    call.uuid,
    call.customer_uuid,
    kindHasField(kind, 'checklist'),
  );
  const confirmReplace = useConfirmReplaceForm();

  // A copy of a shared form is made once the settings are saved. When that
  // fails, the settings stay saved and the user is told the form was not
  // replaced.
  const submitMutation = useManagedMutation<
    { formError?: unknown },
    unknown,
    { body: PatchedCallWorkflowStepRequest; copy?: OfferedStepForm }
  >({
    mutationFn: async ({ body, copy }) => {
      await proposalProtectedCallsWorkflowStepsPartialUpdate({
        path: { uuid: call.uuid, obj_uuid: step.uuid },
        body,
      });
      if (!copy) return {};
      return {
        formError: await copyFormToStep(
          call.uuid,
          step.uuid,
          copy,
          step.checklist ?? null,
        ),
      };
    },
    onSuccess: ({ formError }) => {
      if (formError) {
        showErrorResponse(
          formError,
          translate('The settings were saved, but the step kept its form.'),
        );
      }
    },
    successMessage: translate('Workflow step configuration updated.'),
    refetch,
    invalidateQueries: [
      { queryKey: callWorkflowStepsKey(call.uuid) },
      { queryKey: callWorkflowDescriptionKey(call.uuid) },
      { queryKey: callWorkflowCheckKey(call.uuid) },
      { queryKey: callWorkflowHistoryKey(call.uuid) },
    ],
  });

  const onSubmit = useCallback(
    async (values: StepFormValues) => {
      const copy = stepFormToCopy(values, step.checklist, forms);
      // A copy replacing a form of the call's own may delete that form.
      if (copy && step.checklist && !step.checklist_shared) {
        const steps = await queryClient
          .fetchQuery({
            queryKey: callWorkflowStepsKey(call.uuid),
            queryFn: () => fetchCallWorkflowSteps(call.uuid),
          })
          .catch(() => [step]);
        const confirmed = await confirmReplace(
          step.checklist_name,
          replacedStepFormMessage(call, step, steps),
        );
        if (!confirmed) return;
      }
      const body: PatchedCallWorkflowStepRequest = {
        ...buildStepBody(values, kind),
        // Only when the user actually moved the switch, so saving an
        // unrelated field never re-enables a step somebody else has since
        // turned off.
        ...(values.is_enabled !== step.is_enabled
          ? { is_enabled: values.is_enabled }
          : {}),
      };
      // The step keeps its form until the copy replaces it.
      if (copy) delete body.checklist;
      try {
        await submitMutation.mutateAsync({ body, copy });
      } catch (error) {
        // Pull the table back in line with the backend whatever happened.
        queryClient.invalidateQueries({
          queryKey: callWorkflowStepsKey(call.uuid),
        });
        const errors = stepSubmissionErrors(error);
        if (errors) return errors;
        showErrorResponse(
          error,
          translate('Unable to update workflow step configuration.'),
        );
      }
    },
    [
      kind,
      step,
      forms,
      confirmReplace,
      submitMutation,
      queryClient,
      call,
      showErrorResponse,
    ],
  );

  return (
    <Form<StepFormValues>
      onSubmit={onSubmit}
      initialValues={initialValues}
      mutators={FORM_MUTATORS}
      render={(formProps) => (
        <StepConfigForm
          {...formProps}
          kind={kind}
          call={call}
          step={step}
          isLoading={isLoading}
          showEnableSwitch={showEnableSwitch}
          initialPage={initialPage}
          initialField={initialField}
        />
      )}
    />
  );
};
