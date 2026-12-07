import { ComponentProps } from 'react';
import { Resource } from 'waldur-js-client';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { getReleaseOf } from '@/marketplace/releases/utils';
import { CreatedField } from '@/resource/summary/CreatedField';
import { formatResourceType } from '@/resource/utils';

import { KeyValueButton } from '../KeyValueButton';
import { ResourceStateField } from '../list/ResourceStateField';

import { formatTerminatedAt, getTerminatedAt } from './getTerminatedAt';
import { PlanDetailsField } from './PlanDetailsField';

/**
 * The project's own grace, shown beside its end date only when this resource
 * terminates on that date. An offering grace length uses a different day, and
 * that day is the scheduled termination, not an annotation of the project.
 */
export const getProjectEndGraceNote = (
  projectEnd?: string | null,
  projectEffectiveEnd?: string | null,
  resourceEffectiveEnd?: string | null,
) => {
  if (
    !projectEnd ||
    !projectEffectiveEnd ||
    projectEffectiveEnd === projectEnd ||
    (resourceEffectiveEnd && resourceEffectiveEnd !== projectEffectiveEnd)
  ) {
    return null;
  }
  const days = Math.round(
    (new Date(projectEffectiveEnd).getTime() - new Date(projectEnd).getTime()) /
      86400000,
  );
  return translate('(+{days}d project grace → {graceEnd})', {
    days,
    graceEnd: formatDate(projectEffectiveEnd),
  });
};

export const getResourceSummaryFields = ({
  resource,
  scope,
  offering,
  include,
  exclude,
}: {
  resource: Resource;
  scope?;
  /** The resource's offering, when the page has it loaded. */
  offering?: ComponentProps<typeof PlanDetailsField>['offering'];
  include?: string[];
  exclude?: string[];
}) => {
  const terminatedAt = getTerminatedAt(resource);
  return [
    {
      name: 'name',
      label: translate('Name'),
      value: resource.name,
      hasCopy: true,
    },
    {
      name: 'resource_type',
      label: translate('Resource type'),
      value: formatResourceType(resource),
      hasCopy: true,
    },
    {
      name: 'offering_name',
      label: translate('Offering name'),
      value: resource.offering_name,
      hasCopy: true,
    },
    {
      name: 'customer_name',
      label: translate('Client organization'),
      value: resource.customer_name,
      hasCopy: true,
    },
    {
      name: 'project_name',
      label: translate('Client project'),
      value: resource.project_name,
      hasCopy: true,
    },
    {
      name: 'category_title',
      label: translate('Category'),
      value: resource.category_title,
      hasCopy: true,
    },
    {
      name: 'plan_name',
      label: null,
      value: null,
      custom: <PlanDetailsField resource={resource} offering={offering} />,
    },
    {
      // The release the resource runs, for an offering that publishes them.
      name: 'release_version',
      label: resource.offering_release_settings?.label || translate('Release'),
      value: resource.offering_release_settings?.enabled
        ? getReleaseOf(resource.options)
        : null,
      hasCopy: true,
    },
    {
      name: 'status',
      label: translate('Status'),
      value: (
        <ResourceStateField
          resource={resource}
          shape="pill"
          tone="outline"
          size="sm"
        />
      ),
    },
    {
      name: 'created',
      label: translate('Created'),
      value: <CreatedField resource={resource} />,
    },
    {
      name: 'start_date',
      label: translate('Start date'),
      value: resource.creation_order?.start_date
        ? formatDate(resource.creation_order.start_date)
        : null,
    },
    {
      name: 'end_date',
      label: translate('Termination date'),
      value:
        resource.end_date && !terminatedAt
          ? formatDate(resource.end_date)
          : null,
      tooltip:
        resource.end_date &&
        resource.resource_effective_end_date &&
        new Date(resource.end_date) >
          new Date(resource.resource_effective_end_date)
          ? translate(
              'Resource will be terminated with the project on {date}, before its own end date.',
              { date: formatDate(resource.resource_effective_end_date) },
            )
          : undefined,
    },
    {
      name: 'effective_termination',
      label: translate('Scheduled termination'),
      // Backend-computed: the earliest of the resource's own end date and the
      // project-driven termination date, already grace-aware.
      value:
        resource.resource_effective_end_date && !terminatedAt
          ? formatDate(resource.resource_effective_end_date)
          : null,
      tooltip:
        !resource.end_date && resource.resource_effective_end_date
          ? translate(
              'Resource has no own end date — it will be terminated with the project on {date}.',
              { date: formatDate(resource.resource_effective_end_date) },
            )
          : undefined,
    },
    {
      name: 'terminated_at',
      label: translate('Terminated at'),
      value: terminatedAt ? formatTerminatedAt(terminatedAt) : null,
    },
    {
      name: 'project_end_date',
      label: translate('Project end date'),
      value: resource.project_end_date
        ? [
            formatDate(resource.project_end_date),
            getProjectEndGraceNote(
              resource.project_end_date,
              resource.project_effective_end_date,
              resource.resource_effective_end_date,
            ),
          ]
            .filter(Boolean)
            .join(' ')
        : null,
    },
    {
      name: 'uuid',
      label: translate('UUID'),
      value: resource.uuid,
      valueClass: 'ellipsis',
      hasCopy: true,
    },
    {
      name: 'slug',
      label: translate('Slug'),
      value: resource.slug,
      hasCopy: true,
    },
    {
      name: 'backend_id',
      label: translate('Backend ID'),
      value: resource.backend_id,
      hasCopy: true,
    },
    {
      name: 'effective_id',
      label: translate('Effective ID'),
      value: resource.effective_id,
      hasCopy: true,
    },
    {
      name: 'resource_uuid',
      label: translate('Plugin ID'),
      value: resource.resource_uuid,
      hasCopy: true,
    },
    {
      name: 'paused',
      label: translate('Paused'),
      value: resource.paused,
      tooltip:
        resource.paused && resource.is_in_grace_period
          ? translate('Paused because this resource is in its grace period.')
          : undefined,
    },
    {
      name: 'project_is_in_grace_period',
      label: translate('Project in grace period'),
      value: resource.project_is_in_grace_period,
    },
    {
      name: 'is_in_grace_period',
      label: translate('In grace period'),
      value: resource.is_in_grace_period ? translate('Yes') : null,
    },
    {
      name: 'grace_period_end_date',
      label: translate('Grace period ends'),
      value: resource.grace_period_end_date
        ? formatDate(resource.grace_period_end_date)
        : null,
    },
    {
      name: 'downscaled',
      label: translate('Downscaled'),
      value: resource.downscaled,
    },
    {
      name: 'restrict_member_access',
      label: translate('Restrict member access'),
      value: resource.restrict_member_access,
    },
    {
      name: 'state',
      label: translate('Sync state'),
      value: resource.state,
      tooltip: translate('Shows state of synchronization with accounting.'),
    },
    {
      name: 'backend_metadata.state',
      label: translate('Backend sync'),
      value: resource.backend_metadata?.state,
      tooltip: translate('Shows state of synchronization with backend system.'),
    },
    {
      name: 'backend_metadata.runtime_state',
      label: translate('Runtime state'),
      value: resource.backend_metadata?.runtime_state,
      tooltip: translate(
        'Shows state of a resource as reported by backend system.',
      ),
    },
    {
      name: 'backend_metadata.action',
      label: translate('Current action'),
      value: resource.backend_metadata?.action,
    },
    {
      name: 'error_message',
      label: translate('Error message'),
      value: resource.error_message || scope?.error_message,
      hasCopy: true,
    },
    {
      name: 'error_traceback',
      label: translate('Error traceback'),
      value: resource.error_traceback || scope?.error_traceback,
      hasCopy: true,
    },
    resource.attributes
      ? {
          name: 'attributes',
          label: translate('Attributes'),
          value: Object.keys(resource.attributes).length > 0 && (
            <KeyValueButton
              items={resource.attributes}
              title={translate('Attributes')}
            />
          ),
        }
      : null,
    resource.options && Object.keys(resource.options).length > 0
      ? {
          name: 'options',
          label: translate('Resource options'),
          value: (
            <KeyValueButton
              items={resource.options}
              title={translate('Resource options')}
            />
          ),
        }
      : null,
    resource.backend_metadata
      ? {
          name: 'backend_metadata',
          label: translate('Backend metadata'),
          value: Object.keys(resource.backend_metadata).length > 0 && (
            <KeyValueButton
              items={resource.backend_metadata}
              title={translate('Backend metadata')}
            />
          ),
        }
      : null,
    {
      name: 'username',
      label: translate('Username'),
      value: resource.username,
      hasCopy: true,
    },
  ].filter(
    (field) =>
      field &&
      (!include || include.includes(field.name)) &&
      (!exclude || !exclude.includes(field.name)),
  );
};
