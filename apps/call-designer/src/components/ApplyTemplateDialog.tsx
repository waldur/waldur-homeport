import { StackIcon } from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Form } from 'react-final-form';
import { getFieldErrorMessages } from 'waldur-auth-core';
import { SubmitButton } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  ApplyCallTemplateResponse,
  ProtectedCall,
  proposalProtectedCallsApplyTemplate,
} from 'waldur-js-client';
import { QueryState } from 'waldur-layout';
import { formatErrorResponse, useNotify } from 'waldur-notifications';
import {
  CallTemplateSelect,
  callProposalRolesKey,
  callWorkflowDescriptionKey,
  callWorkflowHistoryKey,
  ChosenTemplateWorkflow,
  mailTypesKey,
} from 'waldur-proposals';
import {
  AlertItem,
  BaseButton,
  Checkbox,
  CloseDialogButton,
  ModalDialog,
  NoResult,
  useModal,
} from 'waldur-ui';

import { callChanged, useCallTemplates } from '../queries';

/** Why the server wants the evaluation to start at the cut-off first; nothing
 * when it refused for another reason. */
const cutoffReason = (error: unknown): string | undefined =>
  getFieldErrorMessages(error, 'set_evaluation_start')[0];

interface FormValues {
  template?: string;
}

/** What applying the template left out or changed besides the workflow. */
const ApplyResult = ({ result }: { result: ApplyCallTemplateResponse }) => {
  const { closeDialog } = useModal();
  return (
    <ModalDialog
      title={translate('Workflow replaced')}
      subtitle={translate(
        'The call now has the workflow of the template "{template}".',
        { template: result.template_name },
      )}
      footer={
        <BaseButton
          variant="primary"
          label={translate('Close')}
          onClick={() => closeDialog()}
        />
      }
    >
      <div className="flex flex-col gap-3">
        {result.evaluation_start_changed && (
          <p className="mb-0">
            {translate(
              "The call now starts evaluation at the round's cut-off instead of on submission.",
            )}
          </p>
        )}
        {result.warnings.length > 0 && (
          <div>
            <p className="mb-1 font-semibold">
              {translate('Some parts could not be carried over:')}
            </p>
            <ul className="mb-0 list-disc pl-5">
              {result.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </ModalDialog>
  );
};

/** Replaces the call's workflow with that of a template the user picks. */
export const ApplyTemplateDialog = ({
  resolve: { call },
}: {
  resolve: { call: Pick<ProtectedCall, 'uuid' | 'name'> };
}) => {
  const templates = useCallTemplates();
  const queryClient = useQueryClient();
  const { closeDialog } = useModal();
  const { showSuccess } = useNotify();
  const [result, setResult] = useState<ApplyCallTemplateResponse | null>(null);
  // The template refused until the call may start evaluation at the cut-off,
  // which only the server's answer tells, and why.
  const [cutoff, setCutoff] = useState<{ template: string; reason: string }>();
  const [agreed, setAgreed] = useState(false);

  const refresh = () =>
    Promise.all([
      callChanged(queryClient),
      ...[
        callProposalRolesKey(call.uuid),
        callWorkflowDescriptionKey(call.uuid),
        callWorkflowHistoryKey(call.uuid),
        mailTypesKey(call.uuid),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    ]);

  const mutation = useMutation({
    mutationFn: async (template: string) => {
      const { data } = await proposalProtectedCallsApplyTemplate({
        path: { uuid: call.uuid },
        body: {
          template,
          set_evaluation_start: cutoff?.template === template && agreed,
        },
      });
      return data;
    },
    onSuccess: async (data) => {
      await refresh();
      // What the template could not give has to be read first.
      if (data.warnings.length || data.evaluation_start_changed) {
        setResult(data);
        return;
      }
      closeDialog();
      showSuccess(translate("The call's workflow has been replaced."));
    },
    onError: (error, template) => {
      const reason = cutoffReason(error);
      if (reason) {
        setCutoff({ template, reason });
        setAgreed(false);
        return;
      }
      // Refused as the call has changed, such as a first proposal.
      void refresh();
    },
  });

  if (result) {
    return <ApplyResult result={result} />;
  }

  return (
    <Form<FormValues>
      onSubmit={({ template }) =>
        mutation.mutateAsync(template).then(
          () => undefined,
          () => undefined,
        )
      }
      render={({ handleSubmit, submitting, invalid, values }) => {
        const needsCutoff =
          cutoff !== undefined && cutoff.template === values.template;
        const failed =
          mutation.isError &&
          !cutoffReason(mutation.error) &&
          mutation.variables === values.template;
        return (
          <form onSubmit={handleSubmit}>
            <ModalDialog
              title={translate('Start the workflow again from a template')}
              subtitle={translate(
                'The evaluator roles, the steps with their notification rules and email wording, and the step forms of {call} are replaced with those of the template as it is now. This cannot be undone.',
                { call: call.name },
              )}
              footer={
                <>
                  <CloseDialogButton label={translate('Cancel')} />
                  <SubmitButton
                    variant="danger"
                    submitting={submitting}
                    label={translate('Replace workflow')}
                    disabled={
                      invalid ||
                      !templates.data?.length ||
                      (needsCutoff && !agreed)
                    }
                  />
                </>
              }
            >
              <QueryState
                query={templates}
                errorTitle={translate('Could not load the call templates')}
                isEmpty={!templates.data?.length}
                empty={
                  <NoResult
                    icon={<StackIcon weight="bold" size={24} />}
                    title={translate('No call templates yet')}
                    message={translate(
                      'Staff publish call templates. Until then, change the workflow on the Steps page.',
                    )}
                    noAction
                  />
                }
              >
                {() => (
                  <>
                    <CallTemplateSelect templates={templates.data} />
                    <ChosenTemplateWorkflow templates={templates.data} />
                    <p className="mt-3 mb-0 text-sm text-quaternary">
                      {translate(
                        "The call's settings, rounds, offerings, documents, application form and team stay. A round's own due dates stay for the steps the template has too. A step form is deleted when only this call uses it and nobody has answered it.",
                      )}
                    </p>
                    {needsCutoff && (
                      <AlertItem
                        variant="warning"
                        type="floating"
                        className="mt-3"
                        title={cutoff.reason}
                        body={
                          <Checkbox
                            label={translate(
                              "Start evaluation at the round's cut-off",
                            )}
                            checked={agreed}
                            onCheckedChange={setAgreed}
                          />
                        }
                      />
                    )}
                    {failed && (
                      <AlertItem
                        variant="error"
                        type="floating"
                        className="mt-3"
                        title={translate('The workflow was not replaced.')}
                        body={formatErrorResponse(mutation.error)}
                      />
                    )}
                  </>
                )}
              </QueryState>
            </ModalDialog>
          </form>
        );
      }}
    />
  );
};
