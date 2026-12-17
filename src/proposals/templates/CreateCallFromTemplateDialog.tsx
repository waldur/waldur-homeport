import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@uirouter/react';
import { FC, ReactNode, useEffect, useRef, useState } from 'react';
import { Form, useForm, useFormState } from 'react-final-form';
import {
  CallImportResponse,
  CallTemplate,
  callTemplatesList,
  proposalProtectedCallsImportCall,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  Card,
  cn,
  CardContent,
  CardHeader,
  EmptyState,
  HelpIcon,
} from 'waldur-ui';

import { format } from '@/core/ErrorMessageFormatter';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { required } from '@/core/validators';
import { SelectGroup, StringGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { NoResult } from '@/navigation/header/search/NoResult';
import { ImportCallResult } from '@/proposals/transfer/ImportCallDialog';

import { originOwner } from './CallTemplateOrigin';
import { CallTemplateStepsPreview } from './CallTemplateStepsPreview';

interface CreateCallFromTemplateDialogProps {
  resolve: {
    managerUuid: string;
    refetch?(): void;
  };
}

interface FormValues {
  template?: string;
  name?: string;
}

const callTemplatesQueryKey = ['call-templates', 'published'];

/**
 * Names the call after the chosen template until the user types a name of
 * their own.
 */
const NameFromTemplate: FC<{ templates: CallTemplate[] }> = ({ templates }) => {
  const form = useForm<FormValues>();
  const { values } = useFormState<FormValues>({
    subscription: { values: true },
  });
  const suggested = useRef<string | undefined>(undefined);
  useEffect(() => {
    const template = templates.find((t) => t.uuid === values.template);
    if (!template) return;
    if (!values.name || values.name === suggested.current) {
      suggested.current = template.name;
      form.change('name', template.name);
    }
    // Only a change of template renames the call; typing a name does not
    // rerun this.
  }, [values.template, templates, form]);
  return null;
};

/**
 * One panel per template stacked in a single grid cell, only the chosen one
 * visible (or the hint, before a choice), so the cell takes the height of the
 * tallest and the dialog keeps its size whichever template is chosen.
 */
const PerTemplate: FC<{
  templates: CallTemplate[];
  hint?: ReactNode;
  render: (template: CallTemplate, chosen: boolean) => ReactNode;
}> = ({ templates, hint, render }) => {
  const { values } = useFormState<FormValues>({
    subscription: { values: true },
  });
  return (
    <span className="grid grid-cols-1">
      <span
        className={cn(
          'col-start-1 row-start-1 grid',
          values.template && 'invisible',
        )}
      >
        {hint}
      </span>
      {templates.map((template) => {
        const chosen = template.uuid === values.template;
        return (
          <span
            key={template.uuid}
            className={cn(
              'col-start-1 row-start-1 min-w-0',
              !chosen && 'invisible',
            )}
          >
            {render(template, chosen)}
          </span>
        );
      })}
    </span>
  );
};

export const CreateCallFromTemplateDialog: FC<
  CreateCallFromTemplateDialogProps
> = ({ resolve }) => {
  const router = useRouter();
  const { closeDialog } = useModal();
  const [result, setResult] = useState<CallImportResponse | null>(null);

  const {
    data: templates,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: callTemplatesQueryKey,
    queryFn: () =>
      callTemplatesList({ query: { o: ['name'], page_size: 100 } }).then(
        (response) => response.data,
      ),
  });

  const mutation = useManagedMutation({
    mutationFn: async (values: FormValues) => {
      const response = await proposalProtectedCallsImportCall({
        body: {
          manager: resolve.managerUuid,
          template: values.template,
          name: values.name,
        },
      });
      return response.data;
    },
    // Warnings have to be read before the dialog goes away.
    closeModal: false,
    refetch: resolve.refetch,
    onSuccess: (data) => {
      if (data.warnings.length) {
        setResult(data);
        return;
      }
      closeDialog();
      router.stateService.go('protected-call.main', {
        call_uuid: data.call_uuid,
      });
    },
    successMessage: translate('Call created as a draft.'),
  });

  if (result) {
    return <ImportCallResult result={result} />;
  }

  return (
    <Form<FormValues>
      onSubmit={(values) => mutation.mutateAsync(values).catch(() => undefined)}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Create call from template')}
            subtitle={translate(
              'The call starts as a draft with the settings and workflow of the template. Add its rounds, offerings and team afterwards.',
            )}
            footer={
              <>
                <CloseDialogButton label={translate('Cancel')} />
                <SubmitButton
                  submitting={submitting || mutation.isPending}
                  label={translate('Create')}
                  invalid={invalid || !templates?.length}
                />
              </>
            }
          >
            {isLoading ? (
              <LoadingSpinner />
            ) : error ? (
              <LoadingErred
                loadData={refetch}
                message={translate('Unable to load call templates.')}
              />
            ) : !templates?.length ? (
              <NoResult
                title={translate('No call templates yet')}
                message={translate(
                  'Staff publish call templates; until then, start from a blank call or import a call file.',
                )}
                buttonTitle={translate('Close')}
                callback={closeDialog}
              />
            ) : (
              <>
                <NameFromTemplate templates={templates} />
                <SelectGroup
                  name="template"
                  label={translate('Template')}
                  required
                  validate={required}
                  simpleValue
                  isClearable={false}
                  placeholder={translate('Choose a template')}
                  options={templates.map((template) => ({
                    value: template.uuid,
                    label: template.name,
                    isPublished: template.is_published !== false,
                    description: template.origin
                      ? originOwner(template.origin)
                        ? `${originOwner(template.origin)} · ${template.origin.process}`
                        : template.origin.process
                      : undefined,
                  }))}
                  formatOptionLabel={(option, meta) => {
                    const label = option.isPublished ? (
                      option.label
                    ) : (
                      <>
                        {option.label}{' '}
                        <Badge variant="warning" tone="outline">
                          {translate('Unpublished')}
                        </Badge>
                      </>
                    );
                    // As formatOptionWithDescription: the organisation and
                    // process under each template in the list (#727).
                    return meta.context === 'menu' && option.description ? (
                      <div className="flex flex-col">
                        <span>{label}</span>
                        <small className="text-quaternary">
                          {option.description}
                        </small>
                      </div>
                    ) : (
                      label
                    );
                  }}
                  description={
                    // Whose process the template models, so templates of
                    // different programmes can be told apart.
                    <PerTemplate
                      templates={templates}
                      render={(template, chosen) =>
                        template.origin ? (
                          <span
                            data-testid={
                              chosen ? 'call-template-origin' : undefined
                            }
                          >
                            {originOwner(template.origin)
                              ? `${originOwner(template.origin)} · ${template.origin.process}`
                              : template.origin.process}
                          </span>
                        ) : null
                      }
                    />
                  }
                />
                <StringGroup
                  name="name"
                  validate={required}
                  label={translate('Call name')}
                  required
                />
                <Card bordered size="sm">
                  <CardHeader>
                    <span className="flex items-center gap-1.5">
                      {translate('Workflow')}
                      <HelpIcon
                        label={translate(
                          'The enabled steps of the template, in the order proposals go through them.',
                        )}
                      />
                    </span>
                  </CardHeader>
                  <CardContent>
                    <PerTemplate
                      templates={templates}
                      hint={
                        // Fills the area the tallest workflow keeps, so
                        // the dialog does not change size.
                        <EmptyState
                          size="sm"
                          message={translate(
                            'Choose a template to see its workflow.',
                          )}
                        />
                      }
                      render={(template, chosen) => (
                        <CallTemplateStepsPreview
                          steps={template.steps}
                          // Only the chosen template's step descriptions are
                          // fetched.
                          templateUuid={chosen ? template.uuid : undefined}
                          bare
                        />
                      )}
                    />
                  </CardContent>
                </Card>
              </>
            )}

            {mutation.error && (
              <AlertItem
                variant="error"
                type="floating"
                className="mt-3"
                title={translate('Unable to create call.')}
                body={format(mutation.error)}
              />
            )}
          </ModalDialog>
        </form>
      )}
    />
  );
};
