import { useQueries, useQuery } from '@tanstack/react-query';
import { FC, useEffect, useMemo, useRef } from 'react';
import { FieldRenderProps } from 'react-final-form';
import {
  marketplaceProviderResourcesList,
  marketplacePublicOfferingsRetrieve,
  marketplaceResourcesList,
  ResourceReferenceConfig,
  ResourceState,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { MAX_PAGE_SIZE } from '@/core/api';
import { UI_STALE_TIME } from '@/core/constants';
import { Link } from '@/core/Link';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { SelectField } from '@/form';
import { translate } from '@/i18n';

/** A referenced resource as an order stores it, or as the form sends it. */
type ReferenceItem = string | { uuid: string; name?: string };

const referenceUuid = (item: ReferenceItem) =>
  typeof item === 'string' ? item : item?.uuid;

const asList = (value: unknown): ReferenceItem[] =>
  Array.isArray(value) ? value : value ? [value as ReferenceItem] : [];

/** The resources an input with `config` refers to: the count it allows. */
export const validateResourceReference =
  (config: ResourceReferenceConfig | undefined, required: boolean) =>
  (value: unknown) => {
    const count = asList(value).length;
    const minimum = config?.min_count;
    const maximum = config?.max_count || 1;
    if (!count) {
      return required ? translate('Select at least one resource.') : undefined;
    }
    if (minimum && count < minimum) {
      return translate('Select at least {count} resources.', {
        count: minimum,
      });
    }
    if (count > maximum) {
      return maximum === 1
        ? translate('Select only one resource.')
        : translate('Select at most {count} resources.', { count: maximum });
    }
    return undefined;
  };

/** Names of the offerings an input accepts, for saying which are needed.
 * An offering the customer cannot see is left out. */
const useOfferingNames = (offeringUuids: string[], enabled: boolean) => {
  const results = useQueries({
    queries: (enabled ? offeringUuids : []).map((uuid) => ({
      queryKey: ['resource-reference-offering', uuid],
      queryFn: () =>
        marketplacePublicOfferingsRetrieve({
          path: { uuid },
          query: { field: ['uuid', 'name'] },
        }).then((response) => response.data),
      staleTime: UI_STALE_TIME,
      retry: false,
    })),
  });
  // useQueries gives a new array every render: recompute when data lands.
  const updatedAtKey = results.map((r) => r.dataUpdatedAt ?? 0).join('|');
  const resultsRef = useRef(results);
  resultsRef.current = results;
  return useMemo(
    () =>
      resultsRef.current
        .map((result) => result.data)
        .filter(Boolean)
        .map((offering) => ({ uuid: offering.uuid, name: offering.name })),

    [updatedAtKey],
  );
};

interface ResourceReferenceFieldProps extends FieldRenderProps<unknown> {
  config?: ResourceReferenceConfig;
  // The order's project; the organization for organization scope.
  projectUuid?: string;
  customerUuid?: string;
  // A provider's form: its own view of the resources.
  providerSide?: boolean;
}

/**
 * A pick of existing resources of the offerings the provider listed, in the
 * order's project or organization and in the states the input accepts.
 * When there is none, it says which offering is needed and links to it.
 */
export const ResourceReferenceField: FC<ResourceReferenceFieldProps> = ({
  input,
  config,
  projectUuid,
  customerUuid,
  providerSide,
}) => {
  const offeringUuids = config?.offering_uuids || [];
  const organizationScope = config?.scope === 'organization';
  const states = (
    config?.allowed_states?.length ? config.allowed_states : ['OK']
  ) as ResourceState[];
  const scopeUuid = organizationScope ? customerUuid : projectUuid;
  const multiple = (config?.max_count || 1) > 1;

  const { data: resources, isLoading } = useQuery({
    queryKey: [
      'resource-reference-resources',
      providerSide,
      offeringUuids,
      config?.scope,
      scopeUuid,
      states,
    ],
    queryFn: () =>
      (providerSide
        ? marketplaceProviderResourcesList
        : marketplaceResourcesList)({
        query: {
          // One comma-separated value: the filter takes the last one of
          // several.
          offering_uuid: [offeringUuids.join(',')],
          ...(organizationScope
            ? { customer_uuid: customerUuid }
            : { project_uuid: projectUuid }),
          state: states,
          page_size: MAX_PAGE_SIZE,
          field: ['uuid', 'name', 'offering_name', 'project_name'],
          o: ['project_name', 'name'],
        },
      }).then((response) => response.data),
    enabled: Boolean(scopeUuid && offeringUuids.length),
    staleTime: UI_STALE_TIME,
  });

  const stored = asList(input.value);
  const selected = stored.map(referenceUuid).filter(Boolean);
  // Stored references the list no longer offers (another state, narrowed
  // settings) stay shown, so that they can be seen and removed.
  const options = useMemo(() => {
    const listed = (resources || []).map((resource) => ({
      value: resource.uuid,
      label: [
        resource.name,
        offeringUuids.length > 1 ? resource.offering_name : undefined,
        organizationScope ? resource.project_name : undefined,
      ]
        .filter(Boolean)
        .join(' · '),
    }));
    const unlisted = stored
      .filter(
        (
          item,
        ): item is { uuid: string; name?: string; project_name?: string } =>
          typeof item === 'object' &&
          !listed.some((option) => option.value === item.uuid),
      )
      .map((item) => ({
        value: item.uuid,
        label: item.name || item.uuid,
      }));
    return [...listed, ...unlisted];
  }, [resources, stored, offeringUuids.length, organizationScope]);
  const offerings = useOfferingNames(
    offeringUuids,
    Boolean(resources) && !options.length,
  );

  // Another project or organization: what was picked in the old one is not
  // there, so the pick starts over rather than being sent unseen.
  const previousScope = useRef(scopeUuid);
  useEffect(() => {
    if (previousScope.current && previousScope.current !== scopeUuid) {
      if (asList(input.value).length) {
        input.onChange([]);
      }
    }
    previousScope.current = scopeUuid;
  }, [scopeUuid]);

  if (!scopeUuid) {
    return (
      <p className="text-quaternary mb-0">
        {organizationScope
          ? translate('Select an organization first.')
          : translate('Select a project first.')}
      </p>
    );
  }

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (!options.length) {
    return (
      <AlertItem
        type="floating"
        variant="warning"
        title={
          organizationScope
            ? translate(
                'This offering needs an existing resource of the following offerings in your organization.',
              )
            : translate(
                'This offering needs an existing resource of the following offerings in this project.',
              )
        }
        body={
          offerings.length ? (
            <ul className="mb-0 ps-4 list-disc">
              {offerings.map((offering) => (
                <li key={offering.uuid}>
                  <Link
                    state="public-offering.marketplace-public-offering"
                    params={{ uuid: offering.uuid }}
                    label={offering.name}
                  />
                </li>
              ))}
            </ul>
          ) : (
            translate('Ask the service provider which resource is needed.')
          )
        }
      />
    );
  }

  return (
    <SelectField
      input={{
        ...input,
        value: multiple ? selected : (selected[0] ?? ''),
        onChange: (value: string | string[]) =>
          input.onChange(Array.isArray(value) ? value : value ? [value] : []),
      }}
      options={options}
      isMulti={multiple}
      simpleValue
      isClearable
      placeholder={
        multiple
          ? translate('Select resources...')
          : translate('Select resource...')
      }
      noOptionsMessage={() => translate('No matching resources')}
    />
  );
};
