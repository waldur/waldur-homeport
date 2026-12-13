import {
  ClipboardTextIcon,
  FlowArrowIcon,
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

import { portal } from './links';
import { ApplicationFormPage } from './pages/ApplicationFormPage';
import { StepFormsPage } from './pages/StepFormsPage';
import { EditableCall, useCallSteps, useEditableCalls } from './queries';
import {
  formHref,
  leaveTo,
  renderLink,
  replace,
  stepsHref,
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

export const App = () => {
  const route = useRoute();
  const { callUuid } = route;
  const onSteps = route.page !== 'application';
  const pageHref = onSteps ? stepsHref : formHref;
  const calls = useEditableCalls();
  const list = calls.data ?? [];
  // A call named in the URL is never swapped for another one: the user would
  // edit the wrong call's form.
  const call = callUuid ? list.find((item) => item.uuid === callUuid) : list[0];

  useEffect(() => {
    if (call && !callUuid) {
      replace(pageHref(call.uuid));
    }
  }, [call, callUuid, pageHref]);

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
        sidebarContent={
          <SidebarSection>
            <SidebarNavItem
              icon={<ClipboardTextIcon size={20} weight="bold" />}
              label={translate('Application form')}
              active={!onSteps}
              // The page already open: no history entry for Back to stop at.
              onClick={() =>
                onSteps
                  ? leaveTo(formHref(callUuid))
                  : replace(formHref(callUuid))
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
              // Another call's same page; a step is the call's own.
              if (uuid !== call?.uuid) {
                void leaveTo(pageHref(uuid));
              }
            }}
            placeholder={list.length ? translate('Choose a call') : undefined}
          />
        }
      >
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
              />
            ) : (
              <ApplicationFormPage key={call.uuid} call={call} />
            )
          }
        </QueryState>
      </AppShell>
    </LinkProvider>
  );
};
