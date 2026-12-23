import { PencilSimpleIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@uirouter/react';
import { FunctionComponent } from 'react';
import { projectsListUsersList, projectsStatsRetrieve } from 'waldur-js-client';

import { Badge, BaseButton } from 'waldur-ui';

import { getResourcesCount } from '@/administration/api';
import { parseSelectData } from '@/core/api';
import { SHORT_STALE_TIME, STALE_TIME, UI_STALE_TIME } from '@/core/constants';
import { lazyComponent } from '@/core/lazyComponent';
import { Panel } from '@/core/Panel';
import { TruncatedMarkdown } from '@/core/TruncatedMarkdown';
import { filterComponentsWithUsage } from '@/customer/dashboard/utils';
import { COMMON_WIDGET_HEIGHT } from '@/dashboard/constants';
import { TeamWidget } from '@/dashboard/TeamWidget';
import { isFeatureVisible } from '@/features/connect';
import { DashboardFeatures, MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { useCreateInvitation } from '@/invitations/actions/useCreateInvitation';
import { AggregateLimitWidget } from '@/marketplace/aggregate-limits/AggregateLimitWidget';
import { UsageViewsSection } from '@/marketplace/aggregate-limits/usage-views/UsageViewsSection';
import { NON_TERMINATED_STATES } from '@/marketplace/resources/list/constants';
import { useModal } from '@/modal/actions';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { isReadOnlyProjectReader } from '@/permissions/isReadOnlyProjectReader';
import { canSeeProjectBilling } from '@/permissions/projectBillingVisibility';
import { canViewTeam } from '@/permissions/teamVisibility';
import { useUser, useProject } from '@/workspace/hooks';

import { ProjectLimitUsageBasedResources } from './dashboard/ProjectLimitUsageBasedResources';
import { ProjectPosixGroupsWidget } from './dashboard/ProjectPosixGroupsWidget';
import { ProjectCreditHealthBlock } from './policy-watch/ProjectCreditHealthBlock';
import { ProjectDashboardCostLimits } from './ProjectDashboardCostLimits';
import { ProjectDashboardCredit } from './ProjectDashboardCredit';
import { ProjectResourceAlerts } from './ProjectResourceAlerts';
import { getProjectTeamChart } from './utils';

const EditFieldDialog = lazyComponent(() =>
  import('./manage/EditFieldDialog').then((module) => ({
    default: module.EditFieldDialog,
  })),
);

export const ProjectDashboard: FunctionComponent<{}> = () => {
  const shouldConcealPrices = isFeatureVisible(
    MarketplaceFeatures.conceal_prices,
  );

  const { openDialog } = useModal();
  const user = useUser();
  const userFromSelector = useUser();
  const project = useProject();

  const router = useRouter();
  const goToUsers = () => router.stateService.go('project-users');
  const showTeam = canViewTeam(user, {
    customerId: project?.customer_uuid,
    projectId: project?.uuid,
  });

  const canEditProject =
    userFromSelector &&
    project &&
    (hasPermission(userFromSelector, {
      permission: PermissionEnum.UPDATE_PROJECT,
      projectId: project.uuid,
    }) ||
      hasPermission(userFromSelector, {
        permission: PermissionEnum.UPDATE_PROJECT,
        customerId: project.customer_uuid,
      }));

  const handleEditStaffNotes = () => {
    openDialog(EditFieldDialog, {
      resolve: { project, name: 'staff_notes' },
      size: 'lg',
    });
  };

  const handleEditDescription = () => {
    openDialog(EditFieldDialog, {
      resolve: { project, name: 'description' },
      size: 'lg',
    });
  };

  const { data: teamData } = useQuery({
    queryKey: ['projectTeamData', project?.uuid],
    queryFn: () => getProjectTeamChart(project),
    staleTime: STALE_TIME,
    // Only the team widget draws it.
    enabled: showTeam,
  });

  const { callback, canInvite, loadingProjects } = useCreateInvitation({
    project: project,
    roleTypes: ['project'],
  });

  const isProjectRemoved = Boolean(project?.is_removed);
  // All of a removed project's resources are terminated, so its usage only
  // shows when terminated resources are counted.
  const includeTerminated =
    isProjectRemoved &&
    isFeatureVisible(DashboardFeatures.usage_include_terminated);

  const {
    data: aggregateLimitData,
    isLoading: isAggregateLimitLoading,
    error: aggregateLimitError,
    refetch: aggregateLimitRefetch,
  } = useQuery({
    queryKey: ['project-stats', project?.uuid, includeTerminated],

    queryFn: () =>
      projectsStatsRetrieve({
        path: { uuid: project?.uuid },
        query: { include_terminated: includeTerminated },
      }).then((r) => r.data),

    refetchOnWindowFocus: false,
    staleTime: SHORT_STALE_TIME,
  });

  const {
    data: aggregateLimitDataForCurrentMonth,
    isLoading: isAggregateLimitLoadingForCurrentMonth,
    error: aggregateLimitErrorForCurrentMonth,
    refetch: aggregateLimitRefetchForCurrentMonth,
  } = useQuery({
    queryKey: [
      'project-stats',
      project?.uuid,
      'current-month',
      includeTerminated,
    ],

    queryFn: () =>
      projectsStatsRetrieve({
        path: { uuid: project?.uuid },
        query: {
          for_current_month: true,
          include_terminated: includeTerminated,
        },
      }).then((r) => r.data),

    refetchOnWindowFocus: false,
    staleTime: SHORT_STALE_TIME,
  });

  const currentMonthFilteredData = filterComponentsWithUsage(
    aggregateLimitDataForCurrentMonth,
  );

  const shouldShowAggregateLimitWidget =
    aggregateLimitData?.components?.length > 0;

  const shouldShowCurrentMonthWidget =
    currentMonthFilteredData?.components?.length > 0;

  // Check if there are limit-based resources to show
  const { data: limitBasedResourcesCount } = useQuery({
    queryKey: ['limit-based-resources-count', project?.uuid],
    queryFn: () =>
      project?.uuid
        ? getResourcesCount({
            project_uuid: project.uuid,
            state: NON_TERMINATED_STATES,
            limit_component_count: 1,
          })
        : 0,
    refetchOnWindowFocus: false,
    staleTime: UI_STALE_TIME,
    enabled: Boolean(project?.uuid),
  });

  const shouldShowLimitBasedResources = (limitBasedResourcesCount || 0) > 0;

  // A call manager reading what their call allocated is not shown its money:
  // the API leaves the cost and credit figures out for them.
  const isCallReader = isReadOnlyProjectReader(user, project);
  const showBillingInfo = canSeeProjectBilling(user, project) && !isCallReader;

  if (!project || !user) {
    return null;
  }
  return (
    <>
      {!isProjectRemoved && <ProjectResourceAlerts project={project} />}
      {(project.description || project.staff_notes) && (
        <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
          {project.description && (
            <div
              className={project.staff_notes ? 'mb-4' : 'mb-4 md:col-span-2'}
              style={COMMON_WIDGET_HEIGHT}
            >
              <Panel
                title={translate('Description')}
                actions={
                  canEditProject &&
                  !isProjectRemoved && (
                    <BaseButton
                      label={translate('Edit')}
                      iconNode={<PencilSimpleIcon weight="bold" />}
                      iconRight
                      onClick={handleEditDescription}
                      tooltip={translate('Edit description')}
                      variant="tertiary"
                      size="lg"
                    />
                  )
                }
                cardBordered
                className="h-full"
              >
                <TruncatedMarkdown
                  text={project.description}
                  title={translate('Description')}
                  maxHeight={120}
                />
              </Panel>
            </div>
          )}
          {project.staff_notes && (user.is_staff || user.is_support) && (
            <div
              className={project.description ? 'mb-4' : 'mb-4 md:col-span-2'}
              style={COMMON_WIDGET_HEIGHT}
            >
              <Panel
                title={
                  <>
                    {translate('Staff Notes')}{' '}
                    <Badge variant="warning" shape="pill" tone="outline">
                      {translate('Internal')}
                    </Badge>
                  </>
                }
                actions={
                  user.is_staff &&
                  !isProjectRemoved && (
                    <BaseButton
                      onClick={handleEditStaffNotes}
                      tooltip={translate('Edit staff notes')}
                      iconNode={<PencilSimpleIcon weight="bold" />}
                      label={translate('Edit')}
                      iconRight
                      variant="tertiary"
                      size="sm"
                    />
                  )
                }
                cardBordered
                className="h-full"
              >
                <TruncatedMarkdown
                  text={project.staff_notes}
                  title={translate('Staff Notes')}
                  maxHeight={120}
                  showInternalBadge={true}
                />
              </Panel>
            </div>
          )}
        </div>
      )}
      {shouldShowLimitBasedResources && (
        <ProjectLimitUsageBasedResources
          showCost={!shouldConcealPrices && showBillingInfo}
        />
      )}
      <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
        {!shouldConcealPrices && showBillingInfo && (
          <div className="mb-4" style={COMMON_WIDGET_HEIGHT}>
            <ProjectDashboardCostLimits project={project} />
          </div>
        )}
        {showTeam && (
          <div className="mb-4" style={COMMON_WIDGET_HEIGHT}>
            <TeamWidget
              api={() =>
                projectsListUsersList({
                  path: { uuid: project.uuid },
                  query: {
                    field: [
                      'user_uuid',
                      'user_full_name',
                      'user_email',
                      'user_image',
                      'role_name',
                    ],

                    page_size: 5,
                  },
                }).then(parseSelectData)
              }
              scope={project}
              chartData={teamData}
              showChart
              onBadgeClick={isProjectRemoved ? undefined : goToUsers}
              onAddClick={isProjectRemoved ? undefined : callback}
              showAdd={canInvite && !isProjectRemoved}
              loadingAdd={loadingProjects}
              className="h-full"
              nameKey="user_full_name"
              emailKey="user_email"
              imageKey="user_image"
            />
          </div>
        )}
        {shouldShowCurrentMonthWidget && (
          <div className="mb-4" style={COMMON_WIDGET_HEIGHT}>
            <AggregateLimitWidget
              project={project}
              data={currentMonthFilteredData}
              isLoading={isAggregateLimitLoadingForCurrentMonth}
              error={aggregateLimitErrorForCurrentMonth}
              refetch={aggregateLimitRefetchForCurrentMonth}
              type="monthly"
              includeTerminated={includeTerminated}
            />
          </div>
        )}
        {shouldShowAggregateLimitWidget && (
          <div className="mb-4" style={COMMON_WIDGET_HEIGHT}>
            <AggregateLimitWidget
              project={project}
              data={aggregateLimitData}
              isLoading={isAggregateLimitLoading}
              error={aggregateLimitError}
              refetch={aggregateLimitRefetch}
              includeTerminated={includeTerminated}
            />
          </div>
        )}
        {showBillingInfo && (
          <ProjectDashboardCredit project={project} className="mb-4" />
        )}
      </div>
      {/* The Health block is for projects with a credit allocation and gates
          itself on one — it renders nothing without. The usage views are about
          quota rather than credit, so they are not tied to an allocation; each
          view ships behind its own dashboard.usage_* feature flag and the
          section renders nothing until an operator enables one. */}
      {showBillingInfo && <ProjectCreditHealthBlock project={project} />}
      {/* Both cover the whole project, beyond the resources a call manager
          reading the allocation may see, and the API refuses them that. */}
      {!isCallReader && (
        <UsageViewsSection
          project={project}
          includeTerminated={includeTerminated}
        />
      )}
      {!isCallReader && <ProjectPosixGroupsWidget project={project} />}
    </>
  );
};
