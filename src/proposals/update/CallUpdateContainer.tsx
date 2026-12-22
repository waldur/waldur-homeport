import { useQuery } from '@tanstack/react-query';
import { useCurrentStateAndParams } from '@uirouter/react';
import classNames from 'classnames';
import { FunctionComponent, useEffect, useMemo } from 'react';
import { proposalProtectedCallsRetrieve } from 'waldur-js-client';

import { ProposalFieldsSection } from 'waldur-proposals';
import { AlertItem, useBreadcrumbs } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { AccessDeniedPage } from '@/error/AccessDeniedPage';
import { InvalidRoutePage } from '@/error/InvalidRoutePage';
import { translate } from '@/i18n';
import { ValidationIcon } from '@/marketplace/common/ValidationIcon';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';
import { LayoutSlot } from '@/navigation/slots';
import { useTitle } from '@/navigation/title';
import { PageBarTab } from '@/navigation/types';
import { usePageTabsTransmitter } from '@/navigation/usePageTabsTransmitter';
import { RoleEnum } from '@/permissions/enums';
import { useValidationRedirect } from '@/proposals/validation/useValidationRedirect';
import { useUser } from '@/workspace/hooks';

import { CallTabs } from '../details/CallTabs';
import { CallTeamScopeSetting } from '../team/CallTeamScopeSetting';
import { RoundTeamsSection } from '../team/RoundTeamsSection';
import {
  PanelChairBadge,
  SetPanelChairButton,
} from '../team/SetPanelChairButton';
import { TeamSection } from '../team/TeamSection';
import { CallExpertWaitingBadge } from '../team/WaitingForContract';
import {
  canOpenCallEditPage,
  canReadCallReviewers,
  canReadCallWorkflow,
  canUpdateCall,
  useCallBreadcrumbItems,
} from '../utils';

import { ApplicantVisibilitySection } from './applicant-visibility/ApplicantVisibilitySection';
import { CallActions } from './CallActions';
import { CallUpdateHero } from './CallUpdateHero';
import { COISettingsSection } from './coi-settings/COISettingsSection';
import { AllocationSettingsSection } from './configuration/AllocationSettingsSection';
import { ApplicationFormSection } from './configuration/ApplicationFormSection';
import { CallResourceTemplates } from './configuration/CallResourceTemplates';
import { GeneralConfigurationSection } from './configuration/GeneralConfigurationSection';
import { CallDocumentsSection } from './documents/CallDocumentsSection';
import {
  callDesignerNoticeTitle,
  EditInCallDesignerLink,
  useCallDesignerHref,
} from './EditInCallDesignerLink';
import { CallEligibilitySection } from './eligibility/CallEligibilitySection';
import { ReviewerEligibilitySection } from './eligibility/ReviewerEligibilitySection';
import { ExpertContractsSection } from './expert-contracts/ExpertContractsSection';
import { CallGeneralSection } from './general/CallGeneralSection';
import { MatchingSection } from './matching/MatchingSection';
import { CallOfferingsSection } from './offerings/CallOfferingsSection';
import { CallPanelsSection } from './panels/CallPanelsSection';
import { CallProposalRolesSection } from './proposal-roles/CallProposalRolesSection';
import { CallRoleMappingsList } from './role-mapping/CallRoleMappingsList';
import { CallRoundsList } from './rounds/CallRoundsList';
import { WorkflowStepsSection } from './workflow-steps/WorkflowStepsSection';

/** The sub-tab with the form picker, which the no-form notice points to. */
const APPLICATION_FORM_TAB = 'application-form';

/** On the Application form tabs: the form's questions are edited in the
 * Call designer app. While the call has none, only the picker's tab says so:
 * the notice offers the picker or starting a form in Call designer. */
const CallDesignerNotice = ({ call, tabKey }) =>
  useCallDesignerHref(call) &&
  (call.compliance_checklist || tabKey === APPLICATION_FORM_TAB) ? (
    <AlertItem
      variant="info"
      iconSize="sm"
      iconClassName="mt-0"
      title={callDesignerNoticeTitle(call)}
      actions={<EditInCallDesignerLink call={call} />}
      className="mb-6"
    />
  ) : null;

const PageHero = ({ call, refetch }) => (
  <>
    {call.state === 'archived' && (
      <AlertItem
        variant="warning"
        iconSize="sm"
        iconClassName="mt-0"
        title={translate('This call is archived and read-only.')}
        body={translate(
          'All items can be browsed, but not edited. To make changes, activate the call first.',
        )}
        actions={<CallActions call={call} refetch={refetch} />}
        className="bg-warning-subtle border-b border-secondary py-2.5 px-6"
      />
    )}
    <div className={classNames(PAGE_CONTAINER_CLASSNAME, 'my-[1.25rem]')}>
      <CallTabs call={call} />
      <CallUpdateHero call={call} refetch={refetch} />
    </div>
  </>
);

const CallCalendarTab = lazyComponent(() =>
  import('@/proposals/calendar/CallCalendarTab').then((module) => ({
    default: module.CallCalendarTab,
  })),
);

const Body = ({ call, refetch, loading }) => {
  const user = useUser();

  const tabs = useMemo<PageBarTab[]>(
    () =>
      [
        {
          // A parent without a `component` renders as a dropdown whose
          // children each map to ?tab=<child key> (see usePageTabsTransmitter).
          // The groups follow what is being configured: the call itself,
          // the application form, the resources, the evaluation and the
          // allocation.
          key: 'call',
          title: translate('Call'),
          defaultKey: 'general',
          children: [
            {
              key: 'general',
              title: translate('General'),
              component: CallGeneralSection,
            },
            {
              key: 'general-config',
              title: translate('General configuration'),
              component: GeneralConfigurationSection,
            },
            {
              key: 'documents',
              title: translate('Documents'),
              component: CallDocumentsSection,
            },
          ],
        },
        {
          key: 'rounds',
          title: (
            <>
              {!call.rounds.length && <ValidationIcon value={false} />}
              {translate('Rounds')}
            </>
          ),
          component: CallRoundsList,
        },
        // Read as the workflow description is: by those who configure the
        // call, staff and support (the backend answers anyone else 404).
        canReadCallWorkflow(user, call)
          ? {
              key: 'calendar',
              title: translate('Calendar'),
              component: CallCalendarTab,
            }
          : null,
        {
          key: 'application',
          title: translate('Application form'),
          defaultKey: 'application-form',
          children: [
            {
              key: 'application-form',
              title: translate('Application form'),
              component: ApplicationFormSection,
            },
            {
              key: 'proposal-fields',
              title: translate('Project details fields'),
              component: ProposalFieldsSection,
            },
            {
              key: 'applicant-eligibility',
              title: translate('Applicant eligibility'),
              component: CallEligibilitySection,
            },
            {
              key: 'applicant-visibility',
              title: translate('Applicant data visibility'),
              component: ApplicantVisibilitySection,
            },
            {
              key: 'resource-templates',
              title: translate('Resource templates'),
              component: CallResourceTemplates,
            },
          ],
        },
        {
          // The call's offerings and what a proposal may request of each.
          key: 'offerings',
          title: translate('Resources'),
          component: CallOfferingsSection,
        },
        {
          key: 'workflow',
          title: translate('Evaluation workflow'),
          defaultKey: 'steps-settings',
          children: [
            {
              key: 'steps-settings',
              title: translate('Steps & settings'),
              component: WorkflowStepsSection,
            },
            {
              key: 'evaluator-roles',
              title: translate('Evaluator roles'),
              component: CallProposalRolesSection,
            },
            {
              key: 'panels',
              title: translate('Panels'),
              component: CallPanelsSection,
            },
            {
              key: 'coi-settings',
              title: translate('COI settings'),
              component: COISettingsSection,
            },
            {
              key: 'reviewer-eligibility',
              title: translate('Reviewer eligibility'),
              component: ReviewerEligibilitySection,
            },
            {
              key: 'matching',
              title: translate('Matching settings'),
              component: MatchingSection,
            },
          ],
        },
        {
          key: 'allocation',
          title: translate('Allocation'),
          defaultKey: 'allocation-settings',
          children: [
            {
              key: 'allocation-settings',
              title: translate('Allocation settings'),
              component: AllocationSettingsSection,
            },
            {
              key: 'role_mapping',
              title: translate('Role mapping'),
              component: CallRoleMappingsList,
            },
          ],
        },
        {
          key: 'team',
          title: translate('Team'),
          // Deliberately NOT gated on isReadOnly as a whole: managing the call
          // team runs on CALL.CREATE_PERMISSION / UPDATE_PERMISSION /
          // DELETE_PERMISSION, which the backend keeps separate from UPDATE_CALL
          // (ProtectedCallViewSet exempts add_user/update_user/delete_user from
          // its blanket gate so organization owners keep team management), and
          // AddUserButton already checks that set itself. Only the panel-chair
          // actions PATCH the call, so only it follows the call's edit lock --
          // hidden, like Remove for users who may not remove, rather than shown
          // disabled.
          component: ({ call, refetch, isReadOnly }) => {
            // On a call whose team is per round, the call names its managers
            // alone; each round its panel members and reviewers.
            const perRound = call.team_scope === 'round';
            return (
              <>
                <CallTeamScopeSetting
                  call={call}
                  refetch={refetch}
                  readOnly={isReadOnly}
                />
                <TeamSection
                  scope={call}
                  // The reviewer role puts its holder in the call's reviewer
                  // pool as accepted, and revoking it declines their entry
                  // there (reviewer_membership in mastermind).
                  roles={
                    perRound
                      ? [RoleEnum.CALL_MANAGER]
                      : [
                          RoleEnum.CALL_MANAGER,
                          RoleEnum.CALL_PANEL_MEMBER,
                          RoleEnum.CALL_REVIEWER,
                        ]
                  }
                  roleTypes={['call', 'call_organizer']}
                  title={
                    perRound
                      ? translate('Call managers')
                      : translate('Call team')
                  }
                  showReviewerProfiles={canReadCallReviewers(user, call)}
                  extraRowActions={
                    isReadOnly || perRound
                      ? undefined
                      : ({ row }) => (
                          <SetPanelChairButton
                            permission={row}
                            call={call}
                            refetch={refetch}
                          />
                        )
                  }
                  hasExtraRowActions={(row) =>
                    row.role_name === RoleEnum.CALL_PANEL_MEMBER
                  }
                  roleSuffix={(row) => (
                    <>
                      <PanelChairBadge row={row} call={call} />
                      {row.role_name === RoleEnum.CALL_PANEL_MEMBER ||
                      row.role_name === RoleEnum.CALL_REVIEWER ? (
                        <CallExpertWaitingBadge
                          call={call}
                          userUuid={row.user_uuid}
                        />
                      ) : null}
                    </>
                  )}
                />
                {perRound ? (
                  <div className="mt-5">
                    <RoundTeamsSection call={call} isReadOnly={isReadOnly} />
                  </div>
                ) : null}
              </>
            );
          },
        },
        // The experts' contracts, on which a call requiring them grants
        // panel and reviewer roles. Read and managed with UPDATE_CALL, so
        // hidden from those without it; read-only on an archived call.
        canUpdateCall(user, call) && {
          key: 'expert-contracts',
          title: translate('Expert contracts'),
          component: ExpertContractsSection,
        },
      ].filter(Boolean) as PageBarTab[],
    [call, user],
  );

  const breadcrumbItems = useCallBreadcrumbItems(call);
  useBreadcrumbs(breadcrumbItems);

  const { tabSpec } = usePageTabsTransmitter(tabs);
  const Component = tabSpec.component;
  const applicationTabKeys = useMemo(
    () =>
      tabs
        .find((tab) => tab.key === 'application')
        ?.children?.map((tab) => tab.key) ?? [],
    [tabs],
  );
  useValidationRedirect();

  const canUpdate = canUpdateCall(user, call);

  // Read-only mirrors what the backend actually enforces: an archived call is
  // frozen server-side (StateValidator(draft, active) on the call update +
  // per-nested-surface archived guards), and every write needs UPDATE_CALL.
  // Draft and active calls are fully editable by a permitted user. The one
  // field-level exception the backend still enforces is applied inside the
  // General and Application form sections: the slug template and the
  // application form are locked once proposals exist (call.has_proposals).
  const isReadOnly = call.state === 'archived' || !canUpdate;

  return (
    <>
      <LayoutSlot name="hero">
        <PageHero call={call} refetch={refetch} />
      </LayoutSlot>
      {!isReadOnly && applicationTabKeys.includes(tabSpec?.key) && (
        <CallDesignerNotice call={call} tabKey={tabSpec.key} />
      )}
      <Component
        call={call}
        refetch={refetch}
        loading={loading}
        isReadOnly={isReadOnly}
      />
    </>
  );
};

/**
 * Reloads the call when the browser shows the page again from its
 * back/forward cache, as after Back from Call designer: the form may have been
 * started or replaced there.
 */
const useRefetchOnPageRestore = (refetch: () => void) => {
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        refetch();
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [refetch]);
};

export const CallUpdateContainer: FunctionComponent = () => {
  const {
    params: { call_uuid },
  } = useCurrentStateAndParams();
  const user = useUser();

  const {
    data: call,
    isLoading,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['CallUpdateContainer', call_uuid],

    queryFn: () =>
      proposalProtectedCallsRetrieve({ path: { uuid: call_uuid } }).then(
        (r) => r.data,
      ),

    refetchOnWindowFocus: false,
  });

  useRefetchOnPageRestore(refetch);
  useTitle(call ? call.name : translate('Call update'));

  return isLoading ? (
    <LoadingSpinner />
  ) : error ? (
    <h3>{translate('Unable to load call details.')}</h3>
  ) : call ? (
    // The route carries no permission guard -- `data.permissions` hooks run
    // against Redux state only, so they cannot answer "may this user edit
    // *this* call". Checked here instead, where the call is in hand.
    canOpenCallEditPage(user, call) ? (
      <Body refetch={refetch} loading={isRefetching} call={call} />
    ) : (
      <AccessDeniedPage />
    )
  ) : (
    <InvalidRoutePage />
  );
};
