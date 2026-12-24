import {
  CaretRightIcon,
  ClipboardTextIcon,
  CopySimpleIcon,
  DotsThreeVerticalIcon,
  LockSimpleIcon,
  PencilSimpleIcon,
  PlusIcon,
  QuestionIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import {
  AlertItem,
  AppLink,
  Badge,
  BaseButton,
  buttonVariants,
  LoadingSpinner,
  Menu,
  NoResult,
} from 'waldur-ui';

import { FormEditor } from '../components/FormEditor';
import {
  NewTemplateDialog,
  RenameTemplateDialog,
  useDeleteTemplate,
} from '../components/TemplateDialogs';
import { PreviewFormButton } from '../components/WholePreview';
import {
  FormTemplate,
  TEMPLATE_TYPES,
  useEditableCalls,
  useFormTemplates,
  useIsStaff,
  useTemplateOwners,
} from '../queries';
import {
  appCrumb,
  leaveTo,
  replace,
  templateHref,
  templatesHref,
} from '../router';

const ROW_CLASSES =
  'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-secondary bg-primary px-4 py-3';

/** Whom the template belongs to. */
const ScopeBadge = ({ template }: { template: FormTemplate }) => (
  <Badge variant="neutral" size="sm">
    {template.customer_name ?? translate('Whole portal')}
  </Badge>
);

/** A template the user reads but may not change. */
const ReadOnlyBadge = () => (
  <span className="inline-flex items-center gap-1 text-sm text-tertiary">
    <LockSimpleIcon weight="bold" aria-hidden="true" />
    {translate('Read-only')}
  </span>
);

const questionsLabel = (count: number | undefined) =>
  count === 1
    ? translate('1 question')
    : translate('{count} questions', { count: count ?? 0 });

/** Opens the New template dialog, then the template it made. */
const NewTemplateButton = ({
  callUuid,
  customerUuid,
  source,
  label = translate('New template'),
  variant = 'primary',
}: {
  callUuid?: string;
  customerUuid?: string;
  /** The template to copy, chosen from the start. */
  source?: FormTemplate;
  label?: string;
  variant?: 'primary' | 'tertiary';
}) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <BaseButton
        variant={variant}
        size="lg"
        label={label}
        iconNode={
          source ? <CopySimpleIcon weight="bold" /> : <PlusIcon weight="bold" />
        }
        onClick={() => setOpen(true)}
      />
      <NewTemplateDialog
        open={open}
        customerUuid={customerUuid}
        source={source}
        onClose={() => setOpen(false)}
        onCreated={(uuid) => leaveTo(templateHref(uuid, callUuid))}
      />
    </>
  );
};

/** Renaming and deleting a template the user may change. */
const TemplateMenu = ({
  template,
  onDeleted,
}: {
  template: FormTemplate;
  onDeleted?(): void;
}) => {
  const [renaming, setRenaming] = useState(false);
  const remove = useDeleteTemplate(onDeleted);
  return (
    <>
      <Menu>
        <Menu.TriggerButton
          variant="tertiary"
          size="lg"
          caret={false}
          aria-label={translate('Actions for {template}', {
            template: template.name,
          })}
          iconNode={<DotsThreeVerticalIcon weight="bold" />}
        />
        <Menu.Content look="actions" side="bottom" align="end">
          <Menu.Item
            icon={<PencilSimpleIcon weight="bold" />}
            onSelect={() => setRenaming(true)}
          >
            {translate('Edit name and description')}
          </Menu.Item>
          <Menu.Item
            icon={<TrashIcon weight="bold" />}
            className="text-danger"
            onSelect={() => remove(template)}
          >
            {translate('Delete')}
          </Menu.Item>
        </Menu.Content>
      </Menu>
      <RenameTemplateDialog
        open={renaming}
        template={template}
        onClose={() => setRenaming(false)}
      />
    </>
  );
};

const TemplateRow = ({
  template,
  callUuid,
}: {
  template: FormTemplate;
  callUuid?: string;
}) => (
  <li className={ROW_CLASSES}>
    <AppLink
      to={templateHref(template.uuid, callUuid)}
      className="group min-w-0 flex-1 rounded-md no-underline hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <span className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 font-semibold group-hover:text-brand group-hover:underline">
          {template.name}
          <CaretRightIcon
            weight="bold"
            className="text-tertiary group-hover:text-brand"
            aria-hidden="true"
          />
        </span>
        <ScopeBadge template={template} />
      </span>
      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-secondary">
        <span>{questionsLabel(template.questions_count)}</span>
        {template.can_edit === false && <ReadOnlyBadge />}
      </span>
      {template.description && (
        <span className="mt-1 block text-sm text-tertiary wrap-anywhere">
          {template.description}
        </span>
      )}
    </AppLink>
    {template.can_edit !== false && <TemplateMenu template={template} />}
  </li>
);

/** The user edits no call, keeps no organization's templates, nor is staff. */
const NoTemplateRights = () => (
  <NoResult
    icon={<LockSimpleIcon weight="bold" size={24} />}
    title={translate('You have no access to form templates')}
    message={translate(
      'An organization’s templates are shown to those who manage one of its calls or may create calls in it.',
    )}
    noAction
  />
);

const TemplateList = ({
  callUuid,
  customerUuid,
}: {
  callUuid?: string;
  customerUuid?: string;
}) => {
  const owners = useTemplateOwners();
  const calls = useEditableCalls();
  const templates = useFormTemplates();
  const keepsTemplates = owners.isStaff || Boolean(owners.data?.length);
  // Either one is enough to see the templates; only both together tell that
  // the user has neither.
  const seesTemplates = keepsTemplates || Boolean(calls.data?.length);
  const rights = {
    isLoading: !seesTemplates && (owners.isLoading || calls.isLoading),
    isError: !seesTemplates && (owners.isError || calls.isError),
    refetch: () => Promise.all([owners.refetch(), calls.refetch()]),
  };
  return (
    <Page>
      <PageHeader
        title={translate('Form templates')}
        description={translate(
          'Application and step forms that calls start their own forms from. A form started from a template is a copy: changing the template later leaves it as it is.',
        )}
        actions={
          keepsTemplates ? (
            <NewTemplateButton
              callUuid={callUuid}
              customerUuid={customerUuid}
            />
          ) : undefined
        }
      />
      <QueryState
        query={rights}
        errorTitle={translate('Could not load your calls and organizations')}
        isEmpty={!seesTemplates}
        empty={<NoTemplateRights />}
      >
        {() => (
          <QueryState
            query={templates}
            errorTitle={translate('Could not load the templates')}
            isEmpty={!templates.data?.length}
            empty={
              <NoResult
                icon={<ClipboardTextIcon weight="bold" size={24} />}
                title={translate('There are no templates yet')}
                message={
                  keepsTemplates
                    ? translate(
                        'Make one blank, or save a call’s form as a template from its page.',
                      )
                    : translate(
                        'Your organization’s call organizers and staff make them.',
                      )
                }
                noAction={!keepsTemplates}
                actions={
                  keepsTemplates ? (
                    <NewTemplateButton
                      callUuid={callUuid}
                      customerUuid={customerUuid}
                    />
                  ) : undefined
                }
              />
            }
          >
            {() => (
              <div className="flex flex-col gap-6">
                {TEMPLATE_TYPES.map((type) => {
                  const ofType = templates.data.filter(
                    (template) => template.checklist_type === type,
                  );
                  const heading = `templates-${type}`;
                  return (
                    <section key={type} aria-labelledby={heading}>
                      <h2
                        id={heading}
                        className="mb-2 text-base font-semibold text-primary"
                      >
                        {type === 'proposal_compliance'
                          ? translate('Application forms')
                          : translate('Step forms')}
                      </h2>
                      {ofType.length ? (
                        <ul className="flex flex-col gap-2">
                          {ofType.map((template) => (
                            <TemplateRow
                              key={template.uuid}
                              template={template}
                              callUuid={callUuid}
                            />
                          ))}
                        </ul>
                      ) : (
                        <p className="rounded-lg border border-dashed border-secondary px-4 py-6 text-center text-tertiary">
                          {type === 'proposal_compliance'
                            ? translate('No application form templates yet.')
                            : translate('No step form templates yet.')}
                        </p>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </QueryState>
        )}
      </QueryState>
    </Page>
  );
};

/** Why the user may only read the template. */
const readOnlyReason = (
  template: FormTemplate,
  owners: Pick<ReturnType<typeof useTemplateOwners>, 'data' | 'isStaff'>,
) => {
  const context = {
    template: template.name,
    organization: template.customer_name,
  };
  const keepsTemplates = owners.isStaff || Boolean(owners.data?.length);
  if (!template.customer) {
    return keepsTemplates
      ? translate(
          '{template} is shared by the whole portal, so only staff can change it. Make a copy to change it for your organization.',
          context,
        )
      : translate(
          '{template} is shared by the whole portal, so only staff can change it. A form you start from it is a copy that you can change.',
          context,
        );
  }
  return owners.data?.some((owner) => owner.customer_uuid === template.customer)
    ? translate(
        'A call uses {template} itself, not a copy of it, so only staff can change it. Make a copy to change it without changing that call.',
        context,
      )
    : translate(
        'Only staff and the call organizers of {organization} can change {template}. A form you start from it is a copy that you can change.',
        context,
      );
};

/** For staff, who may also change a template that calls use themselves. */
const UsedItselfNotice = () => (
  <AlertItem
    type="floating"
    variant="info"
    className="mb-4"
    title={translate('Changes here can reach calls')}
    body={translate(
      'Forms started from the template are copies and stay as they are. A call or step that uses the template itself changes with it.',
    )}
  />
);

/** A template the user reads but may not change. */
const ReadOnlyTemplate = ({
  template,
  callUuid,
  customerUuid,
}: {
  template: FormTemplate;
  callUuid?: string;
  customerUuid?: string;
}) => {
  const owners = useTemplateOwners();
  // Who the user is decides the reason given.
  if (owners.isLoading) {
    return <LoadingSpinner />;
  }
  return (
    <NoResult
      icon={<LockSimpleIcon weight="bold" size={24} />}
      title={translate('This template is read-only')}
      message={readOnlyReason(template, owners)}
      actions={
        <div className="flex flex-wrap justify-center gap-3">
          {(owners.isStaff || Boolean(owners.data?.length)) && (
            <NewTemplateButton
              callUuid={callUuid}
              customerUuid={customerUuid}
              source={template}
              label={translate('Make a copy')}
            />
          )}
          <PreviewFormButton formUuid={template.uuid} />
        </div>
      }
    />
  );
};

const TemplateForm = ({
  templateUuid,
  callUuid,
  customerUuid,
  questionUuid,
}: {
  templateUuid: string;
  callUuid?: string;
  customerUuid?: string;
  questionUuid?: string;
}) => {
  const isStaff = useIsStaff();
  const templates = useFormTemplates();
  const template = templates.data?.find((item) => item.uuid === templateUuid);
  const listCrumb = {
    key: 'templates',
    text: translate('Form templates'),
    to: templatesHref(callUuid),
  };
  return (
    <QueryState
      query={templates}
      placement="fill"
      errorTitle={translate('Could not load the templates')}
      isEmpty={!template}
      empty={
        <Page>
          <PageHeader title={translate('Form templates')} />
          <NoResult
            icon={<QuestionIcon weight="bold" size={24} />}
            title={translate('This template is not available')}
            message={translate(
              'It may have been deleted, or belong to an organization whose templates you do not see.',
            )}
            actions={
              <AppLink
                to={templatesHref(callUuid)}
                className={buttonVariants({ variant: 'tertiary', size: 'lg' })}
              >
                {translate('All form templates')}
              </AppLink>
            }
          />
        </Page>
      }
    >
      {() => (
        <Page>
          <PageHeader
            title={template.name}
            badge={<ScopeBadge template={template} />}
            breadcrumbs={[
              appCrumb(callUuid),
              listCrumb,
              { key: 'template', text: template.name, active: true },
            ]}
            description={
              template.description ||
              (template.checklist_type === 'proposal_compliance'
                ? translate(
                    'A template for application forms. A call starts from a copy of it.',
                  )
                : translate(
                    'A template for step forms. A step starts from a copy of it.',
                  ))
            }
            actions={
              template.can_edit !== false ? (
                <TemplateMenu
                  template={template}
                  onDeleted={() => replace(templatesHref(callUuid))}
                />
              ) : undefined
            }
          />
          <FormEditor
            key={template.uuid}
            formUuid={template.uuid}
            questionUuid={questionUuid}
            notice={isStaff ? <UsedItselfNotice /> : undefined}
            readOnly={
              <ReadOnlyTemplate
                template={template}
                callUuid={callUuid}
                customerUuid={customerUuid}
              />
            }
          />
        </Page>
      )}
    </QueryState>
  );
};

/** The form templates, or one template's form. */
export const TemplatesPage = ({
  templateUuid,
  callUuid,
  customerUuid,
  questionUuid,
}: {
  templateUuid?: string;
  /** The call chosen in the app, kept for returning to its pages. */
  callUuid?: string;
  /** Its organization, offered first for a new template. */
  customerUuid?: string;
  questionUuid?: string;
}) =>
  templateUuid ? (
    <TemplateForm
      templateUuid={templateUuid}
      callUuid={callUuid}
      customerUuid={customerUuid}
      questionUuid={questionUuid}
    />
  ) : (
    <TemplateList callUuid={callUuid} customerUuid={customerUuid} />
  );
