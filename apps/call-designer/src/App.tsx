import {
  CalendarDotsIcon,
  ClipboardTextIcon,
  CopySimpleIcon,
  EnvelopeSimpleIcon,
  FlowArrowIcon,
  IdentificationCardIcon,
  ListChecksIcon,
  LockIcon,
  StackIcon,
  TreeStructureIcon,
  UserListIcon,
} from '@phosphor-icons/react';
import { useEffect, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { QueryState, ScopeSwitcher } from 'waldur-layout';
import { setEvaluatorRolesHref, useRoleNames } from 'waldur-proposals';
import { appIcon, AppShell } from 'waldur-shell';
import {
  IBreadcrumbItem,
  LinkProvider,
  NoResult,
  SidebarNavItem,
  SidebarSection,
  useBreadcrumbs,
} from 'waldur-ui';

import { callManageUrl, portal } from './links';
import { ApplicationFormPage } from './pages/ApplicationFormPage';
import { CallTemplatePage } from './pages/CallTemplatePage';
import { ChecksPage } from './pages/ChecksPage';
import { EvaluatorRolesPage } from './pages/EvaluatorRolesPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProjectDetailsPage } from './pages/ProjectDetailsPage';
import { SchedulePage } from './pages/SchedulePage';
import { StepFormsPage } from './pages/StepFormsPage';
import { StepsPage } from './pages/StepsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import {
  EditableCall,
  isArchived,
  useCallSteps,
  useEditableCalls,
  useTemplateOwners,
  useWorkflowCheck,
} from './queries';
import {
  appCrumb,
  callTemplateHref,
  checksHref,
  evaluatorRolesHref,
  formHref,
  leaveTo,
  notificationsHref,
  projectDetailsHref,
  renderLink,
  replace,
  scheduleHref,
  stepsHref,
  templateHref,
  templatesHref,
  useRoute,
  workflowStepsHref,
} from './router';
import { useMatrixChatCheck } from './stepConfig';

// The step settings link to the roles' page here.
setEvaluatorRolesHref(evaluatorRolesHref);

const NoCalls = () => (
  <NoResult
    icon={<ClipboardTextIcon weight="bold" size={24} />}
    title={translate('You have no calls to edit')}
    message={translate(
      'Call managers and call organizers set the forms and the workflow of their calls here.',
    )}
    noAction
  />
);

const CallNotEditable = () => (
  <NoResult
    icon={<LockIcon weight="bold" size={24} />}
    title={translate('You cannot edit this call')}
    message={translate(
      'You may not have permission to update it. Choose another call at the top of the page.',
    )}
    noAction
  />
);

/**
 * The call's name in the picker. Calls with the same name also show their
 * organization, and their short name where that is the same too.
 */
const callName = (call: EditableCall, calls: EditableCall[]) => {
  const sameName = calls.filter((other) => other.name === call.name);
  if (sameName.length === 1) {
    return call.name;
  }
  const sameOrganization = sameName.filter(
    (other) => other.customer_uuid === call.customer_uuid,
  );
  return sameOrganization.length === 1
    ? `${call.name} (${call.customer_name})`
    : `${call.name} (${call.customer_name}, ${call.slug})`;
};

/** The call's name in the picker, marked when it is archived: read-only. */
const callLabel = (call: EditableCall, calls: EditableCall[]) =>
  isArchived(call)
    ? translate('{call} (archived)', { call: callName(call, calls) })
    : callName(call, calls);

/** The menu entry of the step forms, with how many steps have a form. */
const StepFormsNavItem = ({
  callUuid,
  active,
  onList,
}: {
  callUuid: string;
  active: boolean;
  /** The list itself is open, not one step's form. */
  onList: boolean;
}) => {
  const steps = useCallSteps(callUuid);
  const withForm = steps.data?.filter((step) => step.checklist).length;
  return (
    <SidebarNavItem
      icon={<FlowArrowIcon size={20} weight="bold" />}
      label={translate('Step forms')}
      count={withForm || undefined}
      active={active}
      onClick={() => {
        const href = stepsHref(callUuid);
        // The list already open: no history entry for Back to stop at.
        return onList ? replace(href) : leaveTo(href);
      }}
    />
  );
};

/** The menu entry of the checks, with how many errors and warnings they
 * found. */
const ChecksNavItem = ({
  callUuid,
  active,
}: {
  callUuid: string;
  active: boolean;
}) => {
  const check = useWorkflowCheck(callUuid);
  const warnings = check.data?.findings.filter(
    (finding) => finding.severity !== 'info',
  ).length;
  return (
    <SidebarNavItem
      icon={<ListChecksIcon size={20} weight="bold" />}
      label={translate('Checks')}
      count={warnings || undefined}
      active={active}
      onClick={() => {
        const href = checksHref(callUuid);
        return active ? replace(href) : leaveTo(href);
      }}
    />
  );
};

/** The page titles in the top bar's trail, after the app's own crumb. */
const PAGE_TITLES = {
  application: () => translate('Application form'),
  'project-details': () => translate('Project details'),
  steps: () => translate('Step forms'),
  'workflow-steps': () => translate('Steps'),
  'evaluator-roles': () => translate('Evaluator roles'),
  schedule: () => translate('Schedule'),
  notifications: () => translate('Notifications'),
  'call-template': () => translate('Call template'),
  checks: () => translate('Checks'),
  templates: () => translate('Form templates'),
};

/** The trail of a page of the sidebar, as the provider call desk's: the app,
 * then the page. A step's or a template's page sets its own, longer one. */
const PageBreadcrumbs = ({
  page,
  callUuid,
}: {
  page: keyof typeof PAGE_TITLES;
  callUuid?: string;
}) => {
  const items = useMemo<IBreadcrumbItem[]>(
    () => [
      appCrumb(callUuid),
      { key: page, text: PAGE_TITLES[page](), active: true },
    ],
    [page, callUuid],
  );
  useBreadcrumbs(items);
  return null;
};

export const App = () => {
  useMatrixChatCheck();
  useRoleNames();
  const route = useRoute();
  const { callUuid } = route;
  const onSteps = route.page === 'steps' || route.page === 'step';
  const onTemplates = route.page === 'templates' || route.page === 'template';
  // Another call opens on the same page; a step is the call's own. The
  // templates belong to no call: choosing one there keeps the list open.
  const pageHref = onSteps
    ? stepsHref
    : route.page === 'project-details'
      ? projectDetailsHref
      : route.page === 'checks'
        ? checksHref
        : route.page === 'workflow-steps'
          ? workflowStepsHref
          : route.page === 'evaluator-roles'
            ? evaluatorRolesHref
            : route.page === 'schedule'
              ? scheduleHref
              : route.page === 'notifications'
                ? notificationsHref
                : route.page === 'call-template'
                  ? callTemplateHref
                  : onTemplates
                    ? templatesHref
                    : formHref;
  /** Opens a page of the sidebar: the one open already adds no history
   * entry for Back to stop at. */
  const openPage = (href: string, open: boolean) =>
    open ? replace(href) : leaveTo(href);
  const calls = useEditableCalls();
  const list = calls.data ?? [];
  const owners = useTemplateOwners();
  // Whoever edits a call, or keeps an organization's templates, reads them.
  const seesTemplates =
    list.length > 0 || owners.isStaff || Boolean(owners.data?.length);
  // A call named in the URL is never swapped for another one: the user would
  // edit the wrong call's form.
  // Without one, the first call still open opens.
  const call = callUuid
    ? list.find((item) => item.uuid === callUuid)
    : (list.find((item) => !isArchived(item)) ?? list[0]);

  const openTemplate =
    route.page === 'template' ? route.templateUuid : undefined;
  const { questionUuid } = route;
  useEffect(() => {
    if (call && !callUuid) {
      // A template opened without a call stays open.
      replace(
        openTemplate
          ? templateHref(openTemplate, call.uuid, questionUuid)
          : pageHref(call.uuid),
      );
    }
  }, [call, callUuid, pageHref, openTemplate, questionUuid]);

  return (
    <LinkProvider renderLink={renderLink}>
      <AppShell
        appName="call-designer"
        app={{
          icon: appIcon('clipboard-text'),
          title: translate('Call designer'),
          description: translate(
            'The forms and workflow of the calls you manage.',
          ),
        }}
        logoutHref={portal.logout()}
        sidebarContent={
          <>
            <SidebarSection label={translate('Forms')}>
              <SidebarNavItem
                icon={<ClipboardTextIcon size={20} weight="bold" />}
                label={translate('Application form')}
                active={route.page === 'application'}
                onClick={() =>
                  openPage(formHref(callUuid), route.page === 'application')
                }
              />
              <SidebarNavItem
                icon={<IdentificationCardIcon size={20} weight="bold" />}
                label={translate('Project details fields')}
                active={route.page === 'project-details'}
                onClick={() =>
                  openPage(
                    projectDetailsHref(callUuid),
                    route.page === 'project-details',
                  )
                }
              />
              {call && (
                <StepFormsNavItem
                  callUuid={call.uuid}
                  active={onSteps}
                  onList={route.page === 'steps'}
                />
              )}
            </SidebarSection>
            <SidebarSection label={translate('Workflow')}>
              <SidebarNavItem
                icon={<TreeStructureIcon size={20} weight="bold" />}
                label={translate('Steps')}
                active={route.page === 'workflow-steps'}
                onClick={() =>
                  openPage(
                    workflowStepsHref(callUuid),
                    route.page === 'workflow-steps',
                  )
                }
              />
              <SidebarNavItem
                icon={<UserListIcon size={20} weight="bold" />}
                label={translate('Evaluator roles')}
                active={route.page === 'evaluator-roles'}
                onClick={() =>
                  openPage(
                    evaluatorRolesHref(callUuid),
                    route.page === 'evaluator-roles',
                  )
                }
              />
              <SidebarNavItem
                icon={<CalendarDotsIcon size={20} weight="bold" />}
                label={translate('Schedule')}
                active={route.page === 'schedule'}
                onClick={() =>
                  openPage(scheduleHref(callUuid), route.page === 'schedule')
                }
              />
              <SidebarNavItem
                icon={<EnvelopeSimpleIcon size={20} weight="bold" />}
                label={translate('Notifications')}
                active={route.page === 'notifications'}
                onClick={() =>
                  openPage(
                    notificationsHref(callUuid),
                    route.page === 'notifications',
                  )
                }
              />
            </SidebarSection>
            {call && (
              // The checks read the forms and the workflow alike.
              <SidebarSection label={translate('Review')}>
                <ChecksNavItem
                  callUuid={call.uuid}
                  active={route.page === 'checks'}
                />
              </SidebarSection>
            )}
            {(seesTemplates || onTemplates) && (
              <SidebarSection label={translate('Templates')}>
                {call && (
                  <SidebarNavItem
                    icon={<StackIcon size={20} weight="bold" />}
                    label={translate('Call template')}
                    active={route.page === 'call-template'}
                    onClick={() =>
                      openPage(
                        callTemplateHref(callUuid),
                        route.page === 'call-template',
                      )
                    }
                  />
                )}
                <SidebarNavItem
                  icon={<CopySimpleIcon size={20} weight="bold" />}
                  label={translate('Form templates')}
                  active={onTemplates}
                  onClick={() =>
                    openPage(
                      templatesHref(callUuid),
                      route.page === 'templates',
                    )
                  }
                />
              </SidebarSection>
            )}
            {call && (
              <SidebarSection label={translate('In the portal')}>
                <SidebarNavItem
                  label={translate('Back to call')}
                  href={callManageUrl(call.uuid)}
                />
              </SidebarSection>
            )}
          </>
        }
        orgSwitcher={
          <ScopeSwitcher
            label={translate('Calls')}
            caption={translate('Call')}
            scopes={list.map((item) => ({
              id: item.uuid,
              name: callLabel(item, list),
            }))}
            selectedId={call?.uuid}
            onSelect={(uuid) => {
              if (uuid !== call?.uuid) {
                void leaveTo(pageHref(uuid));
              }
            }}
            placeholder={list.length ? translate('Choose a call') : undefined}
          />
        }
      >
        {route.page === 'step' || route.page === 'template' ? null : (
          <PageBreadcrumbs page={route.page} callUuid={callUuid} />
        )}
        {onTemplates ? (
          <TemplatesPage
            templateUuid={
              route.page === 'template' ? route.templateUuid : undefined
            }
            callUuid={callUuid}
            customerUuid={call?.customer_uuid}
            questionUuid={route.questionUuid}
          />
        ) : (
          <QueryState
            query={calls}
            placement="fill"
            errorTitle={translate('Could not load your calls')}
            isEmpty={!call}
            empty={list.length ? <CallNotEditable /> : <NoCalls />}
          >
            {() =>
              onSteps ? (
                <StepFormsPage
                  key={call.uuid}
                  call={call}
                  stepUuid={route.page === 'step' ? route.stepUuid : undefined}
                  questionUuid={route.questionUuid}
                />
              ) : route.page === 'project-details' ? (
                <ProjectDetailsPage key={call.uuid} call={call} />
              ) : route.page === 'workflow-steps' ? (
                <StepsPage key={call.uuid} call={call} />
              ) : route.page === 'evaluator-roles' ? (
                <EvaluatorRolesPage key={call.uuid} call={call} />
              ) : route.page === 'schedule' ? (
                <SchedulePage key={call.uuid} call={call} />
              ) : route.page === 'notifications' ? (
                <NotificationsPage
                  key={call.uuid}
                  call={call}
                  stepKey={route.stepKey}
                />
              ) : route.page === 'call-template' ? (
                <CallTemplatePage key={call.uuid} call={call} />
              ) : route.page === 'checks' ? (
                <ChecksPage key={call.uuid} call={call} />
              ) : (
                <ApplicationFormPage
                  key={call.uuid}
                  call={call}
                  questionUuid={route.questionUuid}
                />
              )
            }
          </QueryState>
        )}
      </AppShell>
    </LinkProvider>
  );
};
