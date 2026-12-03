import { useQuery } from '@tanstack/react-query';
import { get } from 'es-toolkit/compat';
import { FC } from 'react';
import {
  marketplaceProviderOfferingsList,
  ResourceReferenceScopeEnum,
  ResourceReferenceStateEnum,
} from 'waldur-js-client';

import { MAX_PAGE_SIZE } from '@/core/api';
import { UI_STALE_TIME } from '@/core/constants';
import { NumberGroup, SelectGroup } from '@/form';
import { translate } from '@/i18n';
import { K8sFormSection } from '@/marketplace/common/K8sFormSection';

const NAME = 'resource_reference_config';

const parseInteger = (value) =>
  value === '' || value === null || value === undefined
    ? undefined
    : parseInt(value, 10);

const requiredList = (value?: unknown[]) =>
  value?.length ? undefined : translate('Select at least one offering.');

const notBelowMinimum = (value: number | undefined, allValues: object) => {
  const minimum = get(allValues, `${NAME}.min_count`);
  return value && minimum && value < minimum
    ? translate('The maximum must not be below the minimum.')
    : undefined;
};

const getScopeOptions = (): Array<{
  value: ResourceReferenceScopeEnum;
  label: string;
}> => [
  { value: 'project', label: translate("The order's project") },
  {
    value: 'organization',
    label: translate("Any project of the customer's organization"),
  },
];

const getStateOptions = (): Array<{
  value: ResourceReferenceStateEnum;
  label: string;
}> => [
  { value: 'OK', label: translate('OK') },
  { value: 'Creating', label: translate('Creating') },
  { value: 'Updating', label: translate('Updating') },
  { value: 'Erred', label: translate('Erred') },
  { value: 'Terminating', label: translate('Terminating') },
];

/**
 * Settings of a resource reference input: which of the provider's offerings
 * it refers to, where the resources must be, which states count and how
 * many the customer picks.
 */
export const ResourceReferenceConfiguration: FC<{
  offering?: { customer_uuid?: string };
}> = ({ offering }) => {
  const { data: offerings, isLoading } = useQuery({
    queryKey: [
      'resource-reference-provider-offerings',
      offering?.customer_uuid,
    ],
    queryFn: () =>
      marketplaceProviderOfferingsList({
        query: {
          customer_uuid: offering.customer_uuid,
          field: ['uuid', 'name'],
          page_size: MAX_PAGE_SIZE,
          o: ['name'],
        },
      }).then((response) => response.data),
    enabled: Boolean(offering?.customer_uuid),
    staleTime: UI_STALE_TIME,
  });

  return (
    <K8sFormSection title={translate('Referenced resources')} topSeparator>
      <SelectGroup
        space={4}
        name={`${NAME}.offering_uuids`}
        label={translate('Offerings')}
        description={translate(
          'The customer picks existing resources of these offerings of yours. A required input makes ordering possible only with such a resource.',
        )}
        required
        validate={requiredList}
        options={(offerings || []).map((item) => ({
          value: item.uuid,
          label: item.name,
        }))}
        isLoading={isLoading}
        placeholder={translate('Select offerings...')}
        simpleValue
        isMulti
      />
      <SelectGroup
        space={4}
        name={`${NAME}.scope`}
        label={translate('Where the resources must be')}
        options={getScopeOptions()}
        placeholder={translate("The order's project")}
        isClearable={false}
        simpleValue
      />
      <SelectGroup
        space={4}
        name={`${NAME}.allowed_states`}
        label={translate('Resource states that count')}
        description={translate('OK when none is selected.')}
        options={getStateOptions()}
        placeholder={translate('OK')}
        simpleValue
        isMulti
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
        <div>
          <NumberGroup
            space={4}
            label={translate('Minimal resources to select')}
            help={translate('Applies when any is selected; empty means 1')}
            tooltipEnd
            name={`${NAME}.min_count`}
            type="number"
            min="1"
            max="100"
            parse={parseInteger}
          />
        </div>
        <div>
          <NumberGroup
            space={4}
            label={translate('Maximal resources to select')}
            help={translate('Empty means 1')}
            tooltipEnd
            name={`${NAME}.max_count`}
            type="number"
            min="1"
            max="100"
            parse={parseInteger}
            validate={notBelowMinimum}
          />
        </div>
      </div>
    </K8sFormSection>
  );
};
