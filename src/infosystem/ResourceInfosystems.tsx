import { TreeStructureIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  Binding,
  infosystemBindingsList,
  infosystemComponentsRetrieve,
} from 'waldur-js-client';

import { Badge, Popover, PopoverContent, PopoverTrigger, Tag } from 'waldur-ui';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { STALE_TIME } from '@/core/constants';
import { Link } from '@/core/Link';
import { isFeatureVisible } from '@/features/connect';
import { InfosystemFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';

import { useInfosystem } from './hooks';
import { getRoleLabel } from './utils';

interface ResourceMembership {
  infosystem: string;
  /** The components holding the resource, by uuid and name. */
  components: { uuid: string; name: string }[];
}

/** The live bindings of a resource, one entry per infosystem. */
const groupByInfosystem = (bindings: Binding[]): ResourceMembership[] => {
  const byInfosystem = new Map<string, ResourceMembership>();
  bindings.forEach((binding) => {
    const entry = byInfosystem.get(binding.environment) || {
      infosystem: binding.environment,
      components: [],
    };
    if (!entry.components.some((item) => item.uuid === binding.component)) {
      entry.components.push({
        uuid: binding.component,
        name: binding.component_name,
      });
    }
    byInfosystem.set(binding.environment, entry);
  });
  return [...byInfosystem.values()];
};

/**
 * The role of a component, and whether the resource is its only one: a
 * single point of failure. Nothing while it is read, or when the user may
 * not see its details.
 */
const ComponentFacts: FC<{ uuid: string }> = ({ uuid }) => {
  const { data } = useQuery({
    queryKey: ['ResourceInfosystemComponent', uuid],
    queryFn: () =>
      infosystemComponentsRetrieve({ path: { uuid } }).then(
        (response) => response.data,
      ),
    staleTime: STALE_TIME,
  });
  if (!data) return null;
  return (
    <>
      <span className="text-tertiary">{getRoleLabel(data.role)}</span>
      {data.kind === 'bound' && data.live_bindings_count === 1 && (
        <Badge
          variant="warning"
          size="sm"
          tooltip={translate(
            'The only resource of the component: a single point of failure.',
          )}
          data-testid="spof-tag"
        >
          {translate('SPOF')}
        </Badge>
      )}
    </>
  );
};

/** `[icon] Lab three-tier › is-db  Database  SPOF`, a link to it. */
const MembershipTag: FC<{ membership: ResourceMembership }> = ({
  membership,
}) => {
  // The binding names the infosystem by uuid only.
  const { data: infosystem } = useInfosystem(membership.infosystem);
  if (!infosystem) return null;
  return (
    <Tag size="sm" className="gap-1.5" data-testid="infosystem-tag">
      <TreeStructureIcon weight="bold" className="size-3.5 text-tertiary" />
      <span className="sr-only">{translate('Part of infosystem')}</span>
      <Link
        state="infosystem.components"
        params={{ infosystem_uuid: infosystem.uuid }}
      >
        {infosystem.name}
        {' › '}
        {membership.components.map((component) => component.name).join(', ')}
      </Link>
      {membership.components.length === 1 && (
        <ComponentFacts uuid={membership.components[0].uuid} />
      )}
    </Tag>
  );
};

/**
 * The infosystems a resource is part of, as tags beside its parent on the
 * details page: a project member sees that their resource belongs to one
 * of the organization's infosystems. The first is shown, any others behind
 * "+N". Nothing when it is part of none, or infosystems are off.
 */
export const ResourceInfosystems: FC<{ resourceUuid: string }> = ({
  resourceUuid,
}) => {
  const enabled = isFeatureVisible(InfosystemFeatures.enabled);
  const { data } = useQuery({
    queryKey: ['ResourceInfosystemBindings', resourceUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemBindingsList({
          query: {
            resource_uuid: resourceUuid,
            is_live: true,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
    enabled: enabled && Boolean(resourceUuid),
  });
  const memberships = useMemo(() => groupByInfosystem(data || []), [data]);
  if (!enabled || !memberships.length) return null;
  const [first, ...others] = memberships;
  return (
    <>
      <MembershipTag membership={first} />
      {others.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="rounded-md"
              aria-label={translate('{count} more infosystems', {
                count: others.length,
              })}
            >
              <Tag size="sm">{`+${others.length}`}</Tag>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="flex flex-col gap-2 p-3">
            {others.map((membership) => (
              <MembershipTag
                key={membership.infosystem}
                membership={membership}
              />
            ))}
          </PopoverContent>
        </Popover>
      )}
    </>
  );
};
