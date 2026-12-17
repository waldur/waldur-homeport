import {
  ClipboardTextIcon,
  CopySimpleIcon,
  FileIcon,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, ReactNode, useRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  proposalProtectedCallsAvailableComplianceChecklistsList,
  proposalProtectedCallsStartApplicationForm,
  proposalProtectedCallsStepChecklistsList,
  proposalProtectedCallsWorkflowStepsStartForm,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import {
  BaseButton,
  CloseDialogButton,
  FormField,
  FormLabel,
  FormText,
  Input,
  ModalDialog,
  ModalShell,
  ModeOptionGroup,
  NativeSelect,
  useModal,
} from 'waldur-ui';

import {
  CALL_FORMS_QUERY_KEY,
  CallStep,
  EditableCall,
  useCallSteps,
  useEditableCalls,
} from '../queries';
import { otherUses, stepsUsingApplicationForm } from '../stepForms';
import { confirmDiscard } from '../unsavedChanges';

type Source = 'template' | 'call' | 'step' | 'blank';

interface SourceOption {
  key: Source;
  title: string;
  description: string;
  icon: ReactNode;
}

const templateSource = (description: string): SourceOption => ({
  key: 'template',
  title: translate('From a template'),
  description,
  icon: <ClipboardTextIcon size={20} weight="bold" />,
});

const blankSource = (): SourceOption => ({
  key: 'blank',
  title: translate('Blank form'),
  description: translate('Start with no questions.'),
  icon: <FileIcon size={20} weight="bold" />,
});

const APPLICATION_SOURCES = (): SourceOption[] => [
  templateSource(
    translate('A form shared by the portal or by your organization.'),
  ),
  {
    key: 'call',
    title: translate('From another call'),
    description: translate('The application form of a call you manage.'),
    icon: <CopySimpleIcon size={20} weight="bold" />,
  },
  blankSource(),
];

const STEP_SOURCES = (): SourceOption[] => [
  templateSource(
    translate('A step form shared by the portal or by your organization.'),
  ),
  {
    key: 'step',
    title: translate('From another step'),
    description: translate('The form of a step of a call you manage.'),
    icon: <CopySimpleIcon size={20} weight="bold" />,
  },
  blankSource(),
];

/** What the form gets and from what, as the start actions take it. */
export interface StartRequest {
  source: Source;
  checklist?: string;
  call?: string;
  step?: string;
  name: string;
}

/**
 * A start request with the form the user agreed to replace: the one the page
 * showed when they started, null for none. The server refuses it when the
 * call or step uses another form by then.
 */
interface AgreedStartRequest extends StartRequest {
  replacing: string | null;
}

/** Asks before replacing a form; false when the user declines. */
const useConfirmReplace = () => {
  const { confirm } = useModal();
  return async (form: string, message: string) => {
    try {
      await confirm(translate('Replace {form}?', { form }), message, {
        positiveButton: translate('Replace form'),
        negativeButton: translate('Cancel'),
      });
      return true;
    } catch {
      return false;
    }
  };
};

/**
 * Starts a form once at a time, after the editor's unsaved changes may go
 * and the user agrees to replace the current form (``confirm``, false to
 * stop). A refusal reloads the call's forms: the page then shows what the
 * server refused against, such as a form set meanwhile.
 */
const useGuardedStart = (
  mutateAsync: (body: AgreedStartRequest) => Promise<unknown>,
) => {
  // A second click before the first request is sent is not a second request.
  const busy = useRef(false);
  return async (body: AgreedStartRequest, confirm: () => Promise<boolean>) => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    try {
      if (!(await confirmDiscard()) || !(await confirm())) {
        return;
      }
      // Its failure is told by the mutation's onError.
      await mutateAsync(body).catch(() => undefined);
    } finally {
      busy.current = false;
    }
  };
};

const useStartFailed = () => {
  const { showError, showErrorResponse } = useNotify();
  const queryClient = useQueryClient();
  return async (error: any) => {
    // ``replace``: a form was set where the page showed none; ``replacing``:
    // the form the user agreed to replace is not the one in place any more.
    const data = error?.response?.data;
    if (data?.replace || data?.replacing) {
      showError(
        translate(
          'Could not start the form: another form was set meanwhile. The page shows it now.',
        ),
      );
    } else {
      showErrorResponse(error, translate('Could not start the form.'));
    }
    await queryClient.invalidateQueries({ queryKey: [CALL_FORMS_QUERY_KEY] });
  };
};

/**
 * What becomes of the call's application form when another one replaces it.
 * ``steps`` is undefined while the call's steps are not loaded.
 */
const replacedFormMessage = (
  call: EditableCall,
  steps: CallStep[] | undefined,
) => {
  const form = call.compliance_checklist_name;
  if (call.compliance_checklist_shared) {
    return translate(
      'This call stops using {form}. It stays available to the other calls and the portal.',
      { form },
    );
  }
  if (!steps) {
    return translate(
      '{form} belongs to this call only. It is deleted with its questions, unless a step of the call uses it too.',
      { form },
    );
  }
  const uses = stepsUsingApplicationForm(call, steps);
  if (uses.length) {
    return translate(
      'The application stops using {form}. It stays on: {uses}.',
      { form, uses: uses.join(', ') },
    );
  }
  return translate(
    '{form} belongs to this call only, so it is deleted with its questions.',
    { form },
  );
};

/**
 * Gives the call a form of its own, asking first when it would replace the
 * one it has. The form replaced is deleted only when nothing else uses it:
 * not another call, nor a step of this call.
 */
export const useStartForm = (call: EditableCall, onDone?: () => void) => {
  const confirmReplace = useConfirmReplace();
  const steps = useCallSteps(call.uuid);
  const { showSuccess } = useNotify();
  const failed = useStartFailed();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (body: AgreedStartRequest) =>
      proposalProtectedCallsStartApplicationForm({
        path: { uuid: call.uuid },
        body: {
          source: body.source as 'template' | 'call' | 'blank',
          checklist: body.checklist,
          call: body.call,
          name: body.name,
          replace: body.replacing !== null,
          replacing: body.replacing,
        },
      }),
    onSuccess: async () => {
      showSuccess(translate('The call has a form of its own.'));
      await queryClient.invalidateQueries({ queryKey: [CALL_FORMS_QUERY_KEY] });
      onDone?.();
    },
    onError: failed,
  });
  const guarded = useGuardedStart(mutation.mutateAsync);
  const start = (body: StartRequest) => {
    // The form the page shows now: a reload while the user confirms must
    // not change what the request replaces.
    const replacing = call.compliance_checklist ?? null;
    return guarded({ ...body, replacing }, () =>
      replacing
        ? confirmReplace(
            call.compliance_checklist_name,
            replacedFormMessage(call, steps.data),
          )
        : Promise.resolve(true),
    );
  };
  return { start, isPending: mutation.isPending };
};

/** What becomes of the step's form when another one replaces it. */
const replacedStepFormMessage = (
  call: EditableCall,
  step: CallStep,
  steps: CallStep[],
) => {
  const form = step.checklist_name;
  if (step.checklist_shared) {
    return translate(
      'This step stops using {form}. It stays available to the other calls and the portal.',
      { form },
    );
  }
  const uses = otherUses(call, step, steps);
  if (uses.length) {
    return translate('This step stops using {form}. It stays on: {uses}.', {
      form,
      uses: uses.join(', '),
    });
  }
  return translate(
    '{form} belongs to this step only. It is deleted with its questions, unless someone has already filled it in.',
    { form },
  );
};

/**
 * Gives a workflow step a form of the call's own, asking first when it would
 * replace the one the step has. The form replaced is deleted only when
 * nothing else uses it, not another call nor another place of this call, and
 * nobody has filled it in yet.
 */
export const useStartStepForm = (
  call: EditableCall,
  step: CallStep,
  steps: CallStep[],
  onDone?: () => void,
) => {
  const confirmReplace = useConfirmReplace();
  const { showSuccess } = useNotify();
  const failed = useStartFailed();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (body: AgreedStartRequest) =>
      proposalProtectedCallsWorkflowStepsStartForm({
        path: { uuid: call.uuid, obj_uuid: step.uuid },
        body: {
          source: body.source as 'template' | 'step' | 'blank',
          checklist: body.checklist,
          step: body.step,
          name: body.name,
          replace: body.replacing !== null,
          replacing: body.replacing,
        },
      }),
    onSuccess: async () => {
      showSuccess(translate('The step has a form of its own.'));
      await queryClient.invalidateQueries({ queryKey: [CALL_FORMS_QUERY_KEY] });
      onDone?.();
    },
    onError: failed,
  });
  const guarded = useGuardedStart(mutation.mutateAsync);
  const start = (body: StartRequest) => {
    // The form the page shows now: a reload while the user confirms must
    // not change what the request replaces.
    const replacing = step.checklist ?? null;
    return guarded({ ...body, replacing }, () =>
      replacing
        ? confirmReplace(
            step.checklist_name,
            replacedStepFormMessage(call, step, steps),
          )
        : Promise.resolve(true),
    );
  };
  return { start, isPending: mutation.isPending };
};

interface Template {
  uuid: string;
  name: string;
  questions_count?: number;
}

/** The templates the call may start from: as the portal's form pickers list them. */
const useTemplates = (
  call: EditableCall,
  kind: 'application' | 'step',
  enabled: boolean,
) =>
  useQuery<Template[]>({
    queryKey: [CALL_FORMS_QUERY_KEY, 'templates', kind, call.uuid],
    queryFn: async () => {
      const query = { customer_uuid: call.customer_uuid, call_uuid: call.uuid };
      const { data } =
        kind === 'application'
          ? await proposalProtectedCallsAvailableComplianceChecklistsList({
              query,
            })
          : await proposalProtectedCallsStepChecklistsList({ query });
      return data;
    },
    enabled,
  });

/** Picks another call the user manages that has an application form. */
const CallPicker = ({
  call,
  value,
  onChange,
}: {
  call: EditableCall;
  value: string;
  onChange(callUuid: string, formName: string): void;
}) => {
  const calls = useEditableCalls();
  const otherCalls = (calls.data ?? []).filter(
    (item) => item.uuid !== call.uuid && item.compliance_checklist,
  );
  return (
    <FormField>
      <FormLabel>{translate('Call')}</FormLabel>
      <NativeSelect
        value={value}
        onChange={(event) => {
          const other = otherCalls.find(
            (item) => item.uuid === event.target.value,
          );
          onChange(event.target.value, other?.compliance_checklist_name ?? '');
        }}
      >
        <option value="">{translate('Choose a call')}</option>
        {otherCalls.map((item) => (
          <option key={item.uuid} value={item.uuid}>
            {item.name}: {item.compliance_checklist_name}
          </option>
        ))}
      </NativeSelect>
      {!calls.isLoading && otherCalls.length === 0 && (
        <FormText className="mt-1.5">
          {translate('None of your other calls has a form.')}
        </FormText>
      )}
    </FormField>
  );
};

/**
 * Picks a call of the organization the user manages, this one first, then a
 * step with a form.
 */
const StepPicker = ({
  call,
  value,
  onChange,
}: {
  call: EditableCall;
  value: string;
  onChange(stepUuid: string, formName: string): void;
}) => {
  const calls = useEditableCalls();
  const [callUuid, setCallUuid] = useState(call.uuid);
  const steps = useCallSteps(callUuid);
  const withForm = (steps.data ?? []).filter((item) => item.checklist);
  const choices = [
    call,
    // Another organization's forms are refused by the server.
    ...(calls.data ?? []).filter(
      (item) =>
        item.uuid !== call.uuid && item.customer_uuid === call.customer_uuid,
    ),
  ];
  return (
    <>
      <FormField>
        <FormLabel>{translate('Call')}</FormLabel>
        <NativeSelect
          value={callUuid}
          onChange={(event) => {
            setCallUuid(event.target.value);
            onChange('', '');
          }}
        >
          {choices.map((item) => (
            <option key={item.uuid} value={item.uuid}>
              {item.name}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField>
        <FormLabel>{translate('Step')}</FormLabel>
        <NativeSelect
          value={value}
          disabled={steps.isLoading}
          onChange={(event) => {
            const picked = withForm.find(
              (item) => item.uuid === event.target.value,
            );
            onChange(event.target.value, picked?.checklist_name ?? '');
          }}
        >
          <option value="">
            {steps.isLoading
              ? translate('Loading…')
              : translate('Choose a step')}
          </option>
          {withForm.map((item) => (
            <option key={item.uuid} value={item.uuid}>
              {item.name}: {item.checklist_name}
            </option>
          ))}
        </NativeSelect>
        {!steps.isLoading && withForm.length === 0 && (
          <FormText className="mt-1.5">
            {translate('No step of this call has a form.')}
          </FormText>
        )}
      </FormField>
    </>
  );
};

interface BodyProps {
  call: EditableCall;
  subtitle: string;
  sources: SourceOption[];
  kind: 'application' | 'step';
  start(body: StartRequest): void;
  isPending: boolean;
}

const Body = ({
  call,
  subtitle,
  sources,
  kind,
  start,
  isPending,
}: BodyProps) => {
  const [source, setSource] = useState<Source>('template');
  const [templateUuid, setTemplateUuid] = useState('');
  // The call (application form) or the step (step form) whose form is copied.
  const [other, setOther] = useState({ uuid: '', formName: '' });
  const [name, setName] = useState('');
  // The name follows the chosen source until the user types one.
  const [named, setNamed] = useState(false);
  const templates = useTemplates(call, kind, source === 'template');
  const otherKey = kind === 'application' ? 'call' : 'step';

  const suggest = (value: string) => {
    if (!named) {
      setName(value);
    }
  };

  const ready =
    name.trim() &&
    (source === 'blank' ||
      (source === 'template' && templateUuid) ||
      (source === otherKey && other.uuid));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready) {
      return;
    }
    start({
      source,
      name: name.trim(),
      checklist: source === 'template' ? templateUuid : undefined,
      [otherKey]: source === otherKey ? other.uuid : undefined,
    });
  };

  const pickOther = (uuid: string, formName: string) => {
    setOther({ uuid, formName });
    suggest(formName);
  };

  return (
    <form onSubmit={submit}>
      <ModalDialog
        title={translate('New form')}
        subtitle={subtitle}
        footer={
          <>
            <CloseDialogButton label={translate('Cancel')} />
            <BaseButton
              type="submit"
              variant="primary"
              label={translate('Create form')}
              disabled={!ready}
              disabledReason={translate(
                'Choose what the form starts from, and give it a name.',
              )}
              pending={isPending}
            />
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <ModeOptionGroup
            ariaLabel={translate('Start from')}
            options={sources}
            value={source}
            onSelect={(key) => {
              setSource(key as Source);
              // The name of what the new source has chosen, if anything.
              suggest(
                key === 'template'
                  ? (templates.data?.find((item) => item.uuid === templateUuid)
                      ?.name ?? '')
                  : key === otherKey
                    ? other.formName
                    : '',
              );
            }}
            size="sm"
          />
          {source === 'template' && (
            <FormField>
              <FormLabel>{translate('Template')}</FormLabel>
              <NativeSelect
                value={templateUuid}
                disabled={templates.isLoading}
                onChange={(event) => {
                  const template = templates.data?.find(
                    (item) => item.uuid === event.target.value,
                  );
                  setTemplateUuid(event.target.value);
                  suggest(template?.name ?? '');
                }}
              >
                <option value="">
                  {templates.isLoading
                    ? translate('Loading…')
                    : translate('Choose a template')}
                </option>
                {templates.data?.map((template) => (
                  <option key={template.uuid} value={template.uuid}>
                    {template.questions_count === undefined
                      ? template.name
                      : `${template.name} (${translate('{count} questions', {
                          count: template.questions_count,
                        })})`}
                  </option>
                ))}
              </NativeSelect>
              {templates.data?.length === 0 && (
                <FormText className="mt-1.5">
                  {translate('There are no templates to copy.')}
                </FormText>
              )}
            </FormField>
          )}
          {source === 'call' && (
            <CallPicker call={call} value={other.uuid} onChange={pickOther} />
          )}
          {source === 'step' && (
            <StepPicker call={call} value={other.uuid} onChange={pickOther} />
          )}
          <FormField>
            <FormLabel>{translate('Name')}</FormLabel>
            <Input
              value={name}
              maxLength={150}
              onChange={(event) => {
                setName(event.target.value);
                setNamed(true);
              }}
            />
            <FormText className="mt-1.5">
              {translate(
                'The form is the call’s own: changing it changes no other call, and the source stays as it is.',
              )}
            </FormText>
          </FormField>
        </div>
      </ModalDialog>
    </form>
  );
};

const ApplicationBody = ({
  call,
  onClose,
}: {
  call: EditableCall;
  onClose(): void;
}) => {
  const { start, isPending } = useStartForm(call, onClose);
  return (
    <Body
      call={call}
      subtitle={call.name}
      sources={APPLICATION_SOURCES()}
      kind="application"
      start={start}
      isPending={isPending}
    />
  );
};

interface NewFormDialogProps {
  call: EditableCall;
  open: boolean;
  onClose(): void;
}

/** Starts the call's own application form from a template, another call or blank. */
export const NewFormDialog = ({ call, open, onClose }: NewFormDialogProps) => (
  <ModalShell open={open} onHide={onClose} size="md">
    {open ? <ApplicationBody call={call} onClose={onClose} /> : null}
  </ModalShell>
);

interface StepBodyProps {
  call: EditableCall;
  step: CallStep;
  steps: CallStep[];
  onClose(): void;
  /** Called once the step has its new form, such as to open it. */
  onStarted?(): void;
}

const StepBody = ({ call, step, steps, onClose, onStarted }: StepBodyProps) => {
  const { start, isPending } = useStartStepForm(call, step, steps, () => {
    onClose();
    onStarted?.();
  });
  return (
    <Body
      call={call}
      subtitle={`${call.name}: ${step.name}`}
      sources={STEP_SOURCES()}
      kind="step"
      start={start}
      isPending={isPending}
    />
  );
};

/**
 * Starts a form of the call's own for a workflow step, from a template,
 * another step or blank.
 */
export const NewStepFormDialog = ({
  open,
  ...props
}: StepBodyProps & { open: boolean }) => (
  <ModalShell open={open} onHide={props.onClose} size="md">
    {open ? <StepBody {...props} /> : null}
  </ModalShell>
);
