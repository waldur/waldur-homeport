import { CopySimpleIcon, FileIcon } from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FormEvent, useRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  checklistsAdminCreate,
  checklistsAdminDestroy,
  checklistsAdminDuplicate,
  checklistsAdminPartialUpdate,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import {
  AlertItem,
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
  Textarea,
  useModal,
} from 'waldur-ui';

import {
  CALL_FORMS_QUERY_KEY,
  EditableCall,
  FormTemplate,
  TEMPLATE_TYPES,
  TemplateType,
  useFormTemplates,
  useTemplateOwners,
  useFormAccess,
} from '../queries';
import { hasUnsavedChanges } from '../unsavedChanges';

const NAME_LIMIT = 150;

/** What a kind of form is called. */
const templateTypeLabel = (type: TemplateType) =>
  type === 'proposal_compliance'
    ? translate('Application form')
    : translate('Step form');

/** Reads the templates, and any call form a template came from, again. */
const useRefreshTemplates = () => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: [CALL_FORMS_QUERY_KEY] });
};

/** Submits a dialog's form once, however fast it is submitted again. */
const useSubmitOnce = (
  mutate: (options: { onSettled(): void }) => void,
  ready: boolean,
) => {
  const busy = useRef(false);
  return (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy.current) {
      return;
    }
    busy.current = true;
    mutate({
      onSettled: () => {
        busy.current = false;
      },
    });
  };
};

/** The message for a template made, naming it when it got another name than
 * the one asked for, which was in use. */
const madeMessage = (message: string, asked: string, made?: string) =>
  made && made !== asked
    ? `${message} ${translate(
        'The name was in use, so it is called {template}.',
        { template: made },
      )}`
    : message;

/** Why a template cannot be made before its organization is known. Without
 * the list, staff would share it with the whole portal unasked. */
const ownersMissing = (
  owners: Pick<ReturnType<typeof useTemplateOwners>, 'isLoading' | 'isError'>,
) =>
  owners.isLoading
    ? translate('Loading your organizations…')
    : owners.isError
      ? translate('Could not load your organizations')
      : undefined;

/**
 * Picks the organization a template belongs to: one the user keeps
 * templates for, or for staff the whole portal (an empty value).
 */
const OwnerPicker = ({
  value,
  onChange,
}: {
  value: string;
  onChange(customerUuid: string): void;
}) => {
  const owners = useTemplateOwners();
  if (owners.isError) {
    return (
      <AlertItem
        type="floating"
        variant="error"
        title={translate('Could not load your organizations')}
        body={
          <BaseButton
            variant="tertiary"
            label={translate('Reload')}
            onClick={() => {
              void owners.refetch();
            }}
          />
        }
      />
    );
  }
  return (
    <FormField>
      <FormLabel>{translate('Organization')}</FormLabel>
      <NativeSelect
        value={value}
        disabled={owners.isLoading}
        onChange={(event) => onChange(event.target.value)}
      >
        {owners.isStaff && !owners.isLoading && (
          <option value="">{translate('Whole portal')}</option>
        )}
        {owners.data?.map((owner) => (
          <option key={owner.uuid} value={owner.customer_uuid}>
            {owner.customer_name}
          </option>
        ))}
      </NativeSelect>
      <FormText className="mt-1.5">
        {owners.isStaff && !owners.isLoading && !value
          ? translate('Every call may start its forms from the template.')
          : translate(
              'Only the calls of this organization start their forms from the template.',
            )}
      </FormText>
    </FormField>
  );
};

/** The organization a new template goes to unless the user picks another. */
const useDefaultOwner = (preferred?: string) => {
  const owners = useTemplateOwners();
  if (
    preferred &&
    owners.data?.some((owner) => owner.customer_uuid === preferred)
  ) {
    return preferred;
  }
  return owners.data?.[0]?.customer_uuid ?? '';
};

type Start = 'blank' | 'copy';

interface NewTemplateBodyProps {
  /** The organization to offer first, such as the chosen call's. */
  customerUuid?: string;
  /** The template to copy, chosen from the start. */
  source?: Pick<FormTemplate, 'uuid' | 'name'>;
  onClose(): void;
  onCreated(templateUuid: string): void;
}

const NewTemplateBody = ({
  customerUuid,
  source: initialSource,
  onClose,
  onCreated,
}: NewTemplateBodyProps) => {
  const [start, setStart] = useState<Start>(initialSource ? 'copy' : 'blank');
  const [type, setType] = useState<TemplateType>('proposal_compliance');
  const [sourceUuid, setSourceUuid] = useState(initialSource?.uuid ?? '');
  const defaultOwner = useDefaultOwner(customerUuid);
  const [owner, setOwner] = useState<string | null>(null);
  const [name, setName] = useState(initialSource?.name ?? '');
  const [named, setNamed] = useState(false);
  const templates = useFormTemplates();
  const missing = ownersMissing(useTemplateOwners());
  const { showSuccess, showErrorResponse } = useNotify();
  const refresh = useRefreshTemplates();
  const customer = owner ?? defaultOwner;
  const source = templates.data?.find((item) => item.uuid === sourceUuid);

  const mutation = useMutation({
    mutationFn: async () => {
      const body = { name: name.trim(), customer: customer || null };
      const { data } =
        start === 'copy'
          ? await checklistsAdminDuplicate({
              path: { uuid: sourceUuid },
              body,
            })
          : await checklistsAdminCreate({
              body: { ...body, checklist_type: type },
            });
      return data;
    },
    onSuccess: async (data) => {
      showSuccess(
        madeMessage(
          translate('The template is ready to edit.'),
          name.trim(),
          data.name,
        ),
      );
      await refresh();
      onClose();
      onCreated(data.uuid);
    },
    onError: (error) =>
      showErrorResponse(error, translate('Could not create the template.')),
  });

  const ready = Boolean(
    !missing && name.trim() && (start === 'blank' || source),
  );
  const submit = useSubmitOnce(
    (options) => mutation.mutate(undefined, options),
    ready,
  );

  return (
    <form onSubmit={submit}>
      <ModalDialog
        title={translate('New template')}
        footer={
          <>
            <CloseDialogButton label={translate('Cancel')} />
            <BaseButton
              type="submit"
              variant="primary"
              label={translate('Create template')}
              disabled={!ready}
              disabledReason={
                missing ??
                translate(
                  'Choose what the template starts from, and give it a name.',
                )
              }
              pending={mutation.isPending}
            />
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <ModeOptionGroup
            ariaLabel={translate('Start from')}
            options={[
              {
                key: 'blank',
                title: translate('Blank template'),
                description: translate('Start with no questions.'),
                icon: <FileIcon size={20} weight="bold" />,
              },
              {
                key: 'copy',
                title: translate('Copy of a template'),
                description: translate(
                  'Its questions, options and conditions.',
                ),
                icon: <CopySimpleIcon size={20} weight="bold" />,
              },
            ]}
            value={start}
            onSelect={(key) => {
              setStart(key as Start);
              if (!named) {
                setName(key === 'copy' ? (source?.name ?? '') : '');
              }
            }}
            size="sm"
          />
          {start === 'blank' ? (
            <FormField>
              <FormLabel>{translate('Template for')}</FormLabel>
              <NativeSelect
                value={type}
                onChange={(event) =>
                  setType(event.target.value as TemplateType)
                }
              >
                {TEMPLATE_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {templateTypeLabel(item)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          ) : (
            <FormField>
              <FormLabel>{translate('Template')}</FormLabel>
              <NativeSelect
                value={sourceUuid}
                disabled={templates.isLoading}
                onChange={(event) => {
                  const picked = templates.data?.find(
                    (item) => item.uuid === event.target.value,
                  );
                  setSourceUuid(event.target.value);
                  if (!named) {
                    setName(picked?.name ?? '');
                  }
                }}
              >
                <option value="">
                  {templates.isLoading
                    ? translate('Loading…')
                    : translate('Choose a template')}
                </option>
                {TEMPLATE_TYPES.map((item) => (
                  <optgroup key={item} label={templateTypeLabel(item)}>
                    {templates.data
                      ?.filter((template) => template.checklist_type === item)
                      .map((template) => (
                        <option key={template.uuid} value={template.uuid}>
                          {template.customer_name
                            ? `${template.name} (${template.customer_name})`
                            : template.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </NativeSelect>
            </FormField>
          )}
          <OwnerPicker value={customer} onChange={setOwner} />
          <FormField>
            <FormLabel>{translate('Name')}</FormLabel>
            <Input
              value={name}
              maxLength={NAME_LIMIT}
              onChange={(event) => {
                setName(event.target.value);
                setNamed(true);
              }}
            />
          </FormField>
        </div>
      </ModalDialog>
    </form>
  );
};

/** Makes a template, blank or as a copy of another. */
export const NewTemplateDialog = ({
  open,
  ...props
}: NewTemplateBodyProps & { open: boolean }) => (
  <ModalShell open={open} onHide={props.onClose} size="md">
    {open ? <NewTemplateBody {...props} /> : null}
  </ModalShell>
);

interface SaveAsTemplateBodyProps {
  /** The form the template is a copy of. */
  formUuid: string;
  formName: string;
  /** The organization running the call. */
  customerUuid: string;
  onClose(): void;
  onCreated?(templateUuid: string): void;
}

const SaveAsTemplateBody = ({
  formUuid,
  formName,
  customerUuid,
  onClose,
  onCreated,
}: SaveAsTemplateBodyProps) => {
  const defaultOwner = useDefaultOwner(customerUuid);
  const [owner, setOwner] = useState<string | null>(null);
  const [name, setName] = useState(formName);
  const missing = ownersMissing(useTemplateOwners());
  // Edits left open in the editor behind the dialog are not on the server.
  const [unsaved] = useState(hasUnsavedChanges);
  const { showSuccess, showErrorResponse } = useNotify();
  const refresh = useRefreshTemplates();
  const customer = owner ?? defaultOwner;
  const mutation = useMutation({
    mutationFn: async () => {
      const { data } = await checklistsAdminDuplicate({
        path: { uuid: formUuid },
        body: { name: name.trim(), customer: customer || null },
      });
      return data;
    },
    onSuccess: async (data) => {
      showSuccess(
        madeMessage(
          translate('Saved as a template. New forms can start from it now.'),
          name.trim(),
          data.name,
        ),
      );
      await refresh();
      onClose();
      onCreated?.(data.uuid);
    },
    onError: (error) =>
      showErrorResponse(error, translate('Could not save the template.')),
  });
  const ready = Boolean(!missing && name.trim());
  const submit = useSubmitOnce(
    (options) => mutation.mutate(undefined, options),
    ready,
  );
  return (
    <form onSubmit={submit}>
      <ModalDialog
        title={translate('Save as template')}
        subtitle={formName}
        footer={
          <>
            <CloseDialogButton label={translate('Cancel')} />
            <BaseButton
              type="submit"
              variant="primary"
              label={translate('Save template')}
              disabled={!ready}
              disabledReason={missing ?? translate('Give the template a name.')}
              pending={mutation.isPending}
            />
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {unsaved && (
            <AlertItem
              type="floating"
              variant="warning"
              title={translate('The open question has unsaved changes')}
              body={translate(
                'The template will not have them. To include them, cancel and save the question first.',
              )}
            />
          )}
          <FormText>
            {translate(
              'The template is a copy of the form as it is now, with its questions, options and conditions. Later changes to either one leave the other as it is.',
            )}
          </FormText>
          <OwnerPicker value={customer} onChange={setOwner} />
          <FormField>
            <FormLabel>{translate('Name')}</FormLabel>
            <Input
              value={name}
              maxLength={NAME_LIMIT}
              onChange={(event) => setName(event.target.value)}
            />
          </FormField>
        </div>
      </ModalDialog>
    </form>
  );
};

/** Copies a call's form into a new template. */
const SaveAsTemplateDialog = ({
  open,
  ...props
}: SaveAsTemplateBodyProps & { open: boolean }) => (
  <ModalShell open={open} onHide={props.onClose} size="md">
    {open ? <SaveAsTemplateBody {...props} /> : null}
  </ModalShell>
);

interface RenameBodyProps {
  template: Pick<FormTemplate, 'uuid' | 'name' | 'description'>;
  onClose(): void;
}

const RenameBody = ({ template, onClose }: RenameBodyProps) => {
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description ?? '');
  const { showSuccess, showErrorResponse } = useNotify();
  const refresh = useRefreshTemplates();
  const mutation = useMutation({
    mutationFn: () =>
      checklistsAdminPartialUpdate({
        path: { uuid: template.uuid },
        body: { name: name.trim(), description },
      }),
    onSuccess: async () => {
      showSuccess(translate('The template is saved.'));
      await refresh();
      onClose();
    },
    onError: (error) =>
      showErrorResponse(error, translate('Could not save the template.')),
  });
  const ready = Boolean(name.trim());
  const submit = useSubmitOnce(
    (options) => mutation.mutate(undefined, options),
    ready,
  );
  return (
    <form onSubmit={submit}>
      <ModalDialog
        title={translate('Edit name and description')}
        footer={
          <>
            <CloseDialogButton label={translate('Cancel')} />
            <BaseButton
              type="submit"
              variant="primary"
              label={translate('Save')}
              disabled={!ready}
              disabledReason={translate('Give the template a name.')}
              pending={mutation.isPending}
            />
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <FormField>
            <FormLabel>{translate('Name')}</FormLabel>
            <Input
              value={name}
              maxLength={NAME_LIMIT}
              onChange={(event) => setName(event.target.value)}
            />
          </FormField>
          <FormField>
            <FormLabel>{translate('Description')}</FormLabel>
            <Textarea
              value={description}
              rows={3}
              onChange={(event) => setDescription(event.target.value)}
            />
            <FormText className="mt-1.5">
              {translate(
                'What the template is for, shown to those choosing a template.',
              )}
            </FormText>
          </FormField>
        </div>
      </ModalDialog>
    </form>
  );
};

/** Changes a template's name and description. */
export const RenameTemplateDialog = ({
  open,
  ...props
}: RenameBodyProps & { open: boolean }) => (
  <ModalShell open={open} onHide={props.onClose} size="md">
    {open ? <RenameBody {...props} /> : null}
  </ModalShell>
);

/**
 * Deletes a template after asking. The server refuses one a call uses or
 * someone has answered; its message says which.
 */
export const useDeleteTemplate = (onDeleted?: () => void) => {
  const { confirm } = useModal();
  const { showSuccess, showErrorResponse } = useNotify();
  const refresh = useRefreshTemplates();
  const mutation = useMutation({
    mutationFn: (template: Pick<FormTemplate, 'uuid'>) =>
      checklistsAdminDestroy({ path: { uuid: template.uuid } }),
    onSuccess: async () => {
      showSuccess(translate('The template is deleted.'));
      onDeleted?.();
      await refresh();
    },
    onError: (error) =>
      showErrorResponse(error, translate('Could not delete the template.')),
  });
  return async (template: Pick<FormTemplate, 'uuid' | 'name'>) => {
    try {
      await confirm(
        translate('Delete {template}?', { template: template.name }),
        translate(
          'Its questions are deleted with it. Forms already started from it keep theirs.',
        ),
        {
          forDeletion: true,
          positiveButton: translate('Delete template'),
          negativeButton: translate('Cancel'),
        },
      );
    } catch {
      return;
    }
    mutation.mutate(template);
  };
};

/**
 * Saves a call's form as a template, for whoever keeps the templates of the
 * call's organization, and staff. Not offered for a form of another kind than
 * `type`, such as a step filling in the application form: the copy would be of
 * that kind too, and no use here.
 */
export const SaveAsTemplateButton = ({
  call,
  type,
  formUuid,
  formName,
}: {
  call: Pick<EditableCall, 'customer_uuid'>;
  type: TemplateType;
  formUuid: string;
  formName: string;
}) => {
  const [open, setOpen] = useState(false);
  const owners = useTemplateOwners();
  // Shown in the form's editor, which has just read it.
  const access = useFormAccess(formUuid, { refetchOnMount: false });
  const keeps =
    owners.isStaff ||
    owners.data?.some((owner) => owner.customer_uuid === call.customer_uuid);
  if (!keeps || access.data?.form?.checklist_type !== type) {
    return null;
  }
  return (
    <>
      <BaseButton
        variant="tertiary"
        size="lg"
        label={translate('Save as template')}
        iconNode={<CopySimpleIcon weight="bold" />}
        onClick={() => setOpen(true)}
      />
      <SaveAsTemplateDialog
        open={open}
        formUuid={formUuid}
        formName={formName}
        customerUuid={call.customer_uuid}
        onClose={() => setOpen(false)}
      />
    </>
  );
};
