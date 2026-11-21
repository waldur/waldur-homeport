import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Binding, infosystemBindingsList } from 'waldur-js-client';

import { Link } from '@/core/Link';
import { isFeatureVisible } from '@/features/connect';
import { InfosystemFeatures } from '@/FeaturesEnums';
import { formatJsxTemplate, translate } from '@/i18n';

import { useInfosystem } from './hooks';

interface ResourceMembership {
  infosystem: string;
  components: string[];
}

/** The live bindings of a resource, one entry per infosystem. */
const groupByInfosystem = (bindings: Binding[]): ResourceMembership[] => {
  const byInfosystem = new Map<string, ResourceMembership>();
  bindings.forEach((binding) => {
    const entry = byInfosystem.get(binding.infosystem) || {
      infosystem: binding.infosystem,
      components: [],
    };
    if (!entry.components.includes(binding.component_name)) {
      entry.components.push(binding.component_name);
    }
    byInfosystem.set(binding.infosystem, entry);
  });
  return [...byInfosystem.values()];
};

const InfosystemMembership: FC<{ membership: ResourceMembership }> = ({
  membership,
}) => {
  // The binding names the infosystem by uuid only.
  const { data: infosystem } = useInfosystem(membership.infosystem);
  if (!infosystem) return null;
  return (
    <p className="text-quaternary text-xs mb-0">
      {translate(
        'Part of infosystem: {infosystem} ({components})',
        {
          infosystem: (
            <Link
              state="infosystem.dashboard"
              params={{ infosystem_uuid: infosystem.uuid }}
            >
              {infosystem.name}
            </Link>
          ),
          components: membership.components.join(', '),
        },
        formatJsxTemplate,
      )}
    </p>
  );
};

/**
 * The infosystems a resource is part of, for its details page: a project
 * member sees that their resource belongs to one of the organization's
 * infosystems. Nothing when it is part of none, or infosystems are off.
 */
export const ResourceInfosystems: FC<{ resourceUuid: string }> = ({
  resourceUuid,
}) => {
  const enabled = isFeatureVisible(InfosystemFeatures.enabled);
  const { data } = useQuery({
    queryKey: ['ResourceInfosystemBindings', resourceUuid],
    queryFn: () =>
      infosystemBindingsList({
        query: { resource_uuid: resourceUuid, is_live: true, page_size: 100 },
      }).then((response) => response.data),
    enabled: enabled && Boolean(resourceUuid),
  });
  const memberships = useMemo(() => groupByInfosystem(data || []), [data]);
  if (!enabled || !memberships.length) return null;
  return (
    <>
      {memberships.map((membership) => (
        <InfosystemMembership
          key={membership.infosystem}
          membership={membership}
        />
      ))}
    </>
  );
};
