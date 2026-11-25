import { useCurrentStateAndParams } from '@uirouter/react';
import { Resource } from 'waldur-js-client';

import { Tag } from 'waldur-ui';

import { Link } from '@/core/Link';
import { formatJsxTemplate, translate } from '@/i18n';
import openstackIcon from '@/images/appstore/icon-openstack.png';
import { isDescendantOf } from '@/navigation/useTabs';

interface ParentLinkProps {
  parent_name: string;
  /** UI-Router state to navigate to */
  state: string;
  /** Params for the state link */
  params: Record<string, string>;
  icon?: string;
  iconAlt?: string;
}

export const ParentLink = ({
  parent_name,
  state,
  params,
  icon,
  iconAlt,
}: ParentLinkProps) => (
  <>
    {icon && <img src={icon} width={15} className="me-1" alt={iconAlt || ''} />}
    {translate(
      'Part of {resource}',
      {
        resource: (
          <Link state={state} params={params}>
            {parent_name}
          </Link>
        ),
      },
      formatJsxTemplate,
    )}
  </>
);

/**
 * The resource's parent as a tag, `[icon] infosys-demo`, a link to it; the
 * header sets it beside the infosystems the resource is part of.
 */
export const ParentResourceLink = ({ resource }: { resource: Resource }) => {
  // In the provider workspace the parent is opened in the provider's view too,
  // as the consumer page is not readable by provider-side roles.
  const { state, params } = useCurrentStateAndParams();
  const inProviderWorkspace = isDescendantOf('marketplace-provider', state);
  if (!resource.parent_uuid || !resource.parent_name) return null;
  return (
    <Tag size="sm" className="gap-1.5" data-testid="parent-resource-tag">
      <img src={openstackIcon} width={14} alt="" />
      <span className="sr-only">{translate('Part of')}</span>
      {inProviderWorkspace ? (
        <Link
          state="marketplace-provider-resource-details"
          params={{ uuid: params.uuid, resource_uuid: resource.parent_uuid }}
        >
          {resource.parent_name}
        </Link>
      ) : (
        <Link
          state="marketplace-resource-details"
          params={{ resource_uuid: resource.parent_uuid }}
        >
          {resource.parent_name}
        </Link>
      )}
    </Tag>
  );
};
