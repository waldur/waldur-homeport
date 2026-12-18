import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { marketplaceResourcesRetrieve } from 'waldur-js-client';

import { STALE_TIME } from '@/core/constants';
import { formatDate } from '@/core/dateUtils';
import { OWN_ERROR_STATE } from '@/core/queryRetry';
import { getErrorStatus } from '@/error/utils';
import { translate } from '@/i18n';
import {
  formatComponentQuantity,
  getComponentLabel,
  QuantityComponent,
} from '@/marketplace/common/componentQuantity';
import { getFormLimitParser } from '@/marketplace/common/registry';
import { ProjectLink } from '@/project/ProjectLink';
import { ResourceLink } from '@/resource/ResourceLink';
import { renderFieldOrDash } from '@/table/utils';

const RESOURCE_FIELDS = [
  'uuid',
  'name',
  'state',
  'offering_name',
  'offering_type',
  'plan_name',
  'project_name',
  'project_uuid',
  'created',
  'limits',
  'offering_components',
] as const;

/**
 * One bound resource, read when its binding is shown: every binding of the
 * same resource shares the request, and a resource that is gone (a 404) is
 * reported as deleted rather than retried or redirected to the error page.
 */
const useBoundResource = (resourceUuid: string | undefined) => {
  const query = useQuery({
    queryKey: ['InfosystemBoundResource', resourceUuid],
    queryFn: () =>
      marketplaceResourcesRetrieve({
        path: { uuid: resourceUuid },
        query: { field: [...RESOURCE_FIELDS] },
      }).then((response) => response.data),
    enabled: Boolean(resourceUuid),
    staleTime: STALE_TIME,
    meta: OWN_ERROR_STATE,
    retry: (failureCount, error) =>
      getErrorStatus(error) !== 404 && failureCount < 2,
  });
  const isDeleted =
    !resourceUuid || (query.isError && getErrorStatus(query.error) === 404);
  return { ...query, isDeleted };
};

/**
 * Limits as "Cores: 4 cores", in the units the offering shows them: the
 * offering type's parser turns the API's figures (MB) into the form's (GB).
 */
/** A marketplace resource's state, as the resource lists name it. */
const getResourceStateLabel = (state: string | undefined) =>
  state
    ? ({
        Creating: translate('Creating'),
        OK: translate('OK'),
        Erred: translate('Erred'),
        Updating: translate('Updating'),
        Terminating: translate('Terminating'),
        Terminated: translate('Terminated'),
      }[state] ?? state)
    : null;

export const formatResourceLimits = (
  limits: Record<string, number> | undefined | null,
  offeringType: string | undefined,
  components: QuantityComponent[] | undefined | null,
): string[] => {
  if (!limits || !Object.keys(limits).length) return [];
  const parsed = offeringType
    ? getFormLimitParser(offeringType)(limits) || limits
    : limits;
  return Object.entries(parsed)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([type, value]) => {
      const component = components?.find((item) => item.type === type);
      return `${getComponentLabel(type, components)}: ${formatComponentQuantity(
        value as number,
        component,
      )}`;
    });
};

export const BoundResourceName: FC<{ uuid: string; name: string }> = ({
  uuid,
  name,
}) => {
  const { isDeleted, data } = useBoundResource(uuid);
  if (isDeleted) {
    return (
      <span>
        {name} <span className="text-tertiary">{translate('(deleted)')}</span>
      </span>
    );
  }
  return <ResourceLink uuid={uuid} label={data?.name || name} />;
};

type DetailField =
  'offering' | 'plan' | 'state' | 'project' | 'limits' | 'created';

/** One property of a bound resource, for a cell of the bindings table. */
export const BoundResourceField: FC<{ uuid: string; field: DetailField }> = ({
  uuid,
  field,
}) => {
  const { data, isLoading } = useBoundResource(uuid);
  if (isLoading) return <span className="text-tertiary">…</span>;
  if (!data) return renderFieldOrDash(null);
  switch (field) {
    case 'offering':
      return renderFieldOrDash(data.offering_name);
    case 'plan':
      return renderFieldOrDash(data.plan_name);
    case 'state':
      return renderFieldOrDash(getResourceStateLabel(data.state));
    case 'project':
      return data.project_uuid ? (
        <ProjectLink
          row={{ uuid: data.project_uuid, name: data.project_name }}
        />
      ) : (
        renderFieldOrDash(null)
      );
    case 'created':
      return renderFieldOrDash(data.created ? formatDate(data.created) : null);
    case 'limits': {
      const lines = formatResourceLimits(
        data.limits as Record<string, number>,
        data.offering_type,
        data.offering_components,
      );
      return lines.length ? (
        <div className="whitespace-nowrap">
          {lines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </div>
      ) : (
        renderFieldOrDash(null)
      );
    }
  }
};
