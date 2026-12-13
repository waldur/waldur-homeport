import {
  ClipboardTextIcon,
  CopySimpleIcon,
  FileIcon,
} from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  proposalProtectedCallsAvailableComplianceChecklistsList,
  proposalProtectedCallsStartApplicationForm,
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
  EditableCall,
  useEditableCalls,
} from '../queries';

type Source = 'template' | 'call' | 'blank';

const SOURCES = () => [
  {
    key: 'template',
    title: translate('From a template'),
    description: translate(
      'A form shared by the portal or by your organization.',
    ),
    icon: <ClipboardTextIcon size={20} weight="bold" />,
  },
  {
    key: 'call',
    title: translate('From another call'),
    description: translate('The application form of a call you manage.'),
    icon: <CopySimpleIcon size={20} weight="bold" />,
  },
  {
    key: 'blank',
    title: translate('Blank form'),
    description: translate('Start with no questions.'),
    icon: <FileIcon size={20} weight="bold" />,
  },
];

/** What the call gets and from what, as the start action takes it. */
export interface StartRequest {
  source: Source;
  checklist?: string;
  call?: string;
  name: string;
}

/**
 * Gives the call a form of its own, asking first when it would replace the
 * one it has: an own form is then deleted, a shared one only detached.
 */
export const useStartForm = (call: EditableCall, onDone?: () => void) => {
  const { confirm } = useModal();
  const { showSuccess, showErrorResponse } = useNotify();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (body: StartRequest) =>
      proposalProtectedCallsStartApplicationForm({
        path: { uuid: call.uuid },
        body: { ...body, replace: Boolean(call.compliance_checklist) },
      }),
    onSuccess: async () => {
      showSuccess(translate('The call has a form of its own.'));
      await queryClient.invalidateQueries({ queryKey: [CALL_FORMS_QUERY_KEY] });
      onDone?.();
    },
    onError: (error) =>
      showErrorResponse(error, translate('Could not start the form.')),
  });
  const start = async (body: StartRequest) => {
    if (call.compliance_checklist) {
      try {
        await confirm(
          translate('Replace {form}?', {
            form: call.compliance_checklist_name,
          }),
          call.compliance_checklist_shared
            ? translate(
                'This call stops using {form}. It stays available to the other calls and the portal.',
                { form: call.compliance_checklist_name },
              )
            : translate(
                '{form} belongs to this call only, so it is deleted with its questions.',
                { form: call.compliance_checklist_name },
              ),
          {
            positiveButton: translate('Replace form'),
            negativeButton: translate('Cancel'),
          },
        );
      } catch {
        return;
      }
    }
    mutation.mutate(body);
  };
  return { start, isPending: mutation.isPending };
};

/** The templates the call may start from: as the portal's form picker lists them. */
const useTemplates = (call: EditableCall, enabled: boolean) =>
  useQuery({
    queryKey: [CALL_FORMS_QUERY_KEY, 'templates', call.uuid],
    queryFn: async () => {
      const { data } =
        await proposalProtectedCallsAvailableComplianceChecklistsList({
          query: { customer_uuid: call.customer_uuid, call_uuid: call.uuid },
        });
      return data;
    },
    enabled,
  });

interface NewFormDialogProps {
  call: EditableCall;
  open: boolean;
  onClose(): void;
}

const Body = ({ call, onClose }: Omit<NewFormDialogProps, 'open'>) => {
  const [source, setSource] = useState<Source>('template');
  const [templateUuid, setTemplateUuid] = useState('');
  const [callUuid, setCallUuid] = useState('');
  const [name, setName] = useState('');
  // The name follows the chosen source until the user types one.
  const [named, setNamed] = useState(false);
  const templates = useTemplates(call, source === 'template');
  const calls = useEditableCalls();
  const otherCalls = (calls.data ?? []).filter(
    (item) => item.uuid !== call.uuid && item.compliance_checklist,
  );
  const { start, isPending } = useStartForm(call, onClose);

  const suggest = (value: string) => {
    if (!named) {
      setName(value);
    }
  };

  const ready =
    name.trim() &&
    (source === 'blank' ||
      (source === 'template' && templateUuid) ||
      (source === 'call' && callUuid));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready) {
      return;
    }
    start({
      source,
      name: name.trim(),
      checklist: source === 'template' ? templateUuid : undefined,
      call: source === 'call' ? callUuid : undefined,
    });
  };

  return (
    <form onSubmit={submit}>
      <ModalDialog
        title={translate('New form')}
        subtitle={call.name}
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
            options={SOURCES()}
            value={source}
            onSelect={(key) => {
              setSource(key as Source);
              // The name of what the new source has chosen, if anything.
              suggest(
                (key === 'template'
                  ? templates.data?.find((item) => item.uuid === templateUuid)
                      ?.name
                  : key === 'call'
                    ? otherCalls.find((item) => item.uuid === callUuid)
                        ?.compliance_checklist_name
                    : undefined) ?? '',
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
                    {template.name} (
                    {translate('{count} questions', {
                      count: template.questions_count,
                    })}
                    )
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
            <FormField>
              <FormLabel>{translate('Call')}</FormLabel>
              <NativeSelect
                value={callUuid}
                onChange={(event) => {
                  const other = otherCalls.find(
                    (item) => item.uuid === event.target.value,
                  );
                  setCallUuid(event.target.value);
                  suggest(other?.compliance_checklist_name ?? '');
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

/** Starts the call's own application form from a template, another call or blank. */
export const NewFormDialog = ({ call, open, onClose }: NewFormDialogProps) => (
  <ModalShell open={open} onHide={onClose} size="md">
    {open ? <Body call={call} onClose={onClose} /> : null}
  </ModalShell>
);
