import {
  ClipboardTextIcon,
  CopySimpleIcon,
  FlowArrowIcon,
  IdentificationCardIcon,
  ListChecksIcon,
  LockIcon,
} from '@phosphor-icons/react';
import { useEffect } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { QueryState, ScopeSwitcher } from 'waldur-layout';
import { appIcon, AppShell } from 'waldur-shell';
import {
  LinkProvider,
  NoResult,
  SidebarNavItem,
  SidebarSection,
} from 'waldur-ui';

import { callManageUrl, portal } from './links';
import { ApplicationFormPage } from './pages/ApplicationFormPage';
import { FormChecksPage } from './pages/FormChecksPage';
import { ProjectDetailsPage } from './pages/ProjectDetailsPage';
import { StepFormsPage } from './pages/StepFormsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import {
  EditableCall,
  useCallSteps,
  useEditableCalls,
  useFormChecks,
  useTemplateOwners,
} from './queries';
import {
  checksHref,
  formHref,
  leaveTo,
  projectDetailsHref,
  renderLink,
  replace,
  stepsHref,
  templateHref,
  templatesHref,
  useRoute,
} from './router';

const NoCalls = () => (
  <NoResult
    icon={<ClipboardTextIcon weight="bold" size={24} />}
    title={translate('You have no calls to edit')}
    message={translate(
      'Call managers and call organizers edit the forms of their calls here. Archived calls are read-only and are not listed.',
    )}
    noAction
  />
);

const CallNotEditable = () => (
  <NoResult
    icon={<LockIcon weight="bold" size={24} />}
    title={translate('You cannot edit the form of this call')}
    message={translate(
      'The call may be archived, or you may not have permission to update it. Choose another call at the top of the page.',
    )}
    noAction
  />
);

/**
 * The call's name in the picker. Calls with the same name also show their
 * organization, and their short name where that is the same too.
 */
const callLabel = (call: EditableCall, calls: EditableCall[]) => {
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

/** The menu entry of the form checks, with how many warnings they found. */
const FormChecksNavItem = ({
  callUuid,
  active,
}: {
  callUuid: string;
  active: boolean;
}) => {
  const checks = useFormChecks(callUuid);
  const warnings = checks.data?.filter(
    (finding) => finding.severity !== 'info',
  ).length;
  return (
    <SidebarNavItem
      icon={<ListChecksIcon size={20} weight="bold" />}
      label={translate('Form checks')}
      count={warnings || undefined}
      active={active}
      onClick={() => {
        const href = checksHref(callUuid);
        return active ? replace(href) : leaveTo(href);
      }}
    />
  );
};

export const App = () => {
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
  const call = callUuid ? list.find((item) => item.uuid === callUuid) : list[0];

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
        appName="call-forms"
        app={{
          icon: appIcon('clipboard-text'),
          title: translate('Call forms'),
          description: translate(
            'The application and step forms of the calls you manage.',
          ),
        }}
        logoutHref={portal.logout()}
        // Only once a call the user can edit is open.
        backLink={
          call
            ? {
                href: callManageUrl(call.uuid),
                label: translate('Back to call'),
              }
            : undefined
        }
        sidebarContent={
          <>
            <SidebarSection>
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
              {call && (
                <FormChecksNavItem
                  callUuid={call.uuid}
                  active={route.page === 'checks'}
                />
              )}
            </SidebarSection>
            {(seesTemplates || onTemplates) && (
              <SidebarSection label={translate('Templates')}>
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
          </>
        }
        orgSwitcher={
          <ScopeSwitcher
            label={translate('Calls')}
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
              ) : route.page === 'checks' ? (
                <FormChecksPage key={call.uuid} call={call} />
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
