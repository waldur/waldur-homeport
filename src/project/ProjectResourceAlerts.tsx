import {
  ArrowsInSimpleIcon,
  Icon,
  PauseCircleIcon,
  XCircleIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { FC, Fragment, ReactNode } from 'react';
import {
  marketplaceResourcesList,
  MarketplaceResourcesListData,
  Resource,
} from 'waldur-js-client';

import { ANNOUNCEMENT_ICON } from '@/administration/utils';
import { formatDate } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { getCostPolicySummary } from '@/customer/cost-policies/costPolicyDetails';
import {
  useCanFixCostPolicy,
  useCostPolicyDialogs,
} from '@/customer/cost-policies/CostPolicyLinks';
import { PROJECT_RESOURCE_ALERTS_KEY } from '@/customer/cost-policies/queryKeys';
import { translate } from '@/i18n';
import { useAttributedCostPolicy } from '@/marketplace/resources/details/PolicyAttributionBanner';
import {
  POLICY_LABELS,
  PolicyAttribution,
} from '@/marketplace/resources/details/ResourceFlags';
import { NON_TERMINATED_STATES } from '@/marketplace/resources/list/constants';
import { AnnouncementBar } from '@/navigation/header/announcements/AnnouncementBar';
import { LayoutSlot } from '@/navigation/slots';
import { Project } from '@/workspace/types';

import {
  getOverdueResources,
  groupRestrictions,
  RestrictionField,
  RestrictionGroup,
} from './resourceAlerts';

const MAX_LINKS = 3;

// How often to look whether what the bars tell is still so. After credit is
// added, say, the policy lifts its pause a couple of minutes later.
const REFRESH_INTERVAL = 60_000;

// The icons of the same restrictions on the resource's own page.
const RESTRICTION_ICONS: Record<RestrictionField, Icon> = {
  paused: PauseCircleIcon,
  downscaled: ArrowsInSimpleIcon,
  restrict_member_access: XCircleIcon,
};

const getRestrictionTitle = (field: RestrictionField, count: number) => {
  switch (field) {
    case 'paused':
      return count === 1
        ? translate('1 resource is paused')
        : translate('{count} resources are paused', { count });
    case 'downscaled':
      return count === 1
        ? translate('1 resource is downscaled')
        : translate('{count} resources are downscaled', { count });
    case 'restrict_member_access':
      return count === 1
        ? translate('Member access to 1 resource is restricted')
        : translate('Member access to {count} resources is restricted', {
            count,
          });
  }
};

/** What is wrong, then the resources it is about, linked. They go in the
 * bar's label: its description is a string that may hold markdown links, which
 * a resource's name must not be read as. */
const AlertLabel: FC<{
  title: string;
  resources: Resource[];
  project: Project;
  renderExtra?(resource: Resource): ReactNode;
}> = ({ title, resources, project, renderExtra }) => {
  const hidden = resources.length - MAX_LINKS;
  return (
    <>
      {title}
      {': '}
      {resources.slice(0, MAX_LINKS).map((resource, index) => (
        <Fragment key={resource.uuid}>
          {index > 0 && ', '}
          <Link
            state="marketplace-resource-details"
            params={{ resource_uuid: resource.uuid }}
            label={resource.name || resource.offering_name}
            className="text-inherit underline"
          />
          {renderExtra?.(resource)}
        </Fragment>
      ))}
      {hidden > 0 && (
        <>
          {', '}
          <Link
            state="project.resources"
            params={{ uuid: project.uuid }}
            label={translate('and {count} more', { count: hidden })}
            className="text-inherit underline"
          />
        </>
      )}
      .
    </>
  );
};

const RestrictionAlert: FC<{
  group: RestrictionGroup;
  project: Project;
  reason: string;
  onDetails?(): void;
  onFix?(): void;
}> = ({ group, project, reason, onDetails, onFix }) => (
  <AnnouncementBar
    icon={RESTRICTION_ICONS[group.field]}
    variant={group.overLimit ? 'danger' : 'warning'}
    label={
      <AlertLabel
        title={getRestrictionTitle(group.field, group.resources.length)}
        resources={group.resources}
        project={project}
      />
    }
    description={reason}
    secondaryActionLabel={translate('Details')}
    onSecondaryAction={onDetails}
    actionLabel={translate('Fix…')}
    onAction={onFix}
    colored
  />
);

const PolicyRestrictionAlert: FC<{
  group: RestrictionGroup;
  attribution: PolicyAttribution;
  project: Project;
}> = ({ group, attribution, project }) => {
  const policy = useAttributedCostPolicy(attribution, REFRESH_INTERVAL);
  const type =
    attribution.policy_class === 'CustomerEstimatedCostPolicy'
      ? 'organization'
      : 'project';
  const canFix = useCanFixCostPolicy(policy, type, project.customer_uuid);
  const { openDetails, openFix } = useCostPolicyDialogs(
    policy,
    type,
    project.customer_uuid,
  );
  const label =
    POLICY_LABELS[attribution.policy_class] || attribution.policy_class;
  // Without the policy the user may not see its figures, so none are given,
  // although the resource's attribution carries the limit.
  const reason = policy
    ? `${label}: ${getCostPolicySummary(policy)}`
    : translate('Set by a policy: {policy}.', { policy: label });
  return (
    <RestrictionAlert
      group={group}
      project={project}
      reason={reason}
      onDetails={policy ? openDetails : undefined}
      onFix={canFix ? openFix : undefined}
    />
  );
};

const FIELDS: MarketplaceResourcesListData['query']['field'] = [
  'uuid',
  'name',
  'offering_name',
  'offering_plugin_options',
  'attributes',
  'state',
  'paused',
  'downscaled',
  'restrict_member_access',
  'usage_limit_restriction',
  'end_date',
  'is_in_grace_period',
  'grace_period_end_date',
];

const loadResources = (
  projectUuid: string,
  query: MarketplaceResourcesListData['query'],
) =>
  marketplaceResourcesList({
    query: {
      project_uuid: projectUuid,
      state: NON_TERMINATED_STATES,
      field: FIELDS,
      page_size: 300, // The most the API returns at once
      ...query,
    },
  }).then((response) => response.data);

const loadAlertResources = async (projectUuid: string) => {
  const [paused, downscaled, restricted, byEndDate] = await Promise.all([
    loadResources(projectUuid, { paused: true }),
    loadResources(projectUuid, { downscaled: true }),
    loadResources(projectUuid, { restrict_member_access: true }),
    // Earliest first, so the ones past their end date are on the first page.
    loadResources(projectUuid, { has_terminate_date: true, o: ['end_date'] }),
  ]);
  return {
    groups: [
      ...groupRestrictions('paused', paused),
      ...groupRestrictions('downscaled', downscaled),
      ...groupRestrictions('restrict_member_access', restricted),
    ],
    overdue: getOverdueResources(byEndDate, DateTime.now().toISODate()),
  };
};

type AlertResources = Awaited<ReturnType<typeof loadAlertResources>>;

const hasAlerts = (data?: AlertResources) =>
  Boolean(data && (data.groups.length || data.overdue.length));

/** What keeps the project's resources from working normally, and why. Shows
 * nothing while it loads, when all is well, or when the lookup fails. */
export const ProjectResourceAlerts: FC<{ project: Project }> = ({
  project,
}) => {
  const { data } = useQuery({
    queryKey: [PROJECT_RESOURCE_ALERTS_KEY, project.uuid],
    queryFn: () => loadAlertResources(project.uuid),
    // Pauses change outside this page; look again on each visit.
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchInterval: (query) =>
      hasAlerts(query.state.data) ? REFRESH_INTERVAL : false,
    meta: { skipGlobalErrorRedirect: true },
  });
  // The slot counts as filled once mounted, so only with something in it.
  if (!data || !hasAlerts(data)) {
    return null;
  }
  return (
    <LayoutSlot name="announcements">
      {data.groups.map((group) =>
        group.attribution ? (
          <PolicyRestrictionAlert
            key={group.key}
            group={group}
            attribution={group.attribution}
            project={project}
          />
        ) : (
          <RestrictionAlert
            key={group.key}
            group={group}
            project={project}
            reason={group.reason}
          />
        ),
      )}
      {data.overdue.length > 0 && (
        <AnnouncementBar
          icon={ANNOUNCEMENT_ICON.warning.icon}
          variant={ANNOUNCEMENT_ICON.warning.variant}
          label={
            <AlertLabel
              title={
                data.overdue.length === 1
                  ? translate('1 resource is past its end date')
                  : translate('{count} resources are past their end date', {
                      count: data.overdue.length,
                    })
              }
              resources={data.overdue}
              project={project}
              renderExtra={(resource) => ` (${formatDate(resource.end_date)})`}
            />
          }
          description={translate(
            'Waiting to be terminated. To keep a resource, extend its end date.',
          )}
          colored
        />
      )}
    </LayoutSlot>
  );
};
