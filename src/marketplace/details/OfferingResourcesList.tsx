import { useCurrentStateAndParams } from '@uirouter/react';
import { FunctionComponent, useMemo } from 'react';
import {
  marketplaceProviderResourcesList,
  MarketplaceProviderResourcesListData,
  ProviderOfferingDetails as Offering,
  Resource,
  ResourceState,
} from 'waldur-js-client';

import { translate } from '@/i18n';
import {
  FILTER_OFFERING_RESOURCE,
  TABLE_OFFERING_RESOURCE,
} from '@/marketplace/details/constants';
import { isDescendantOf } from '@/navigation/useTabs';
import { createFetcher } from '@/table/api';
import { selectProviderOfferingResourcesFilter } from '@/table/generated/ProviderOfferingResourcesFilter';
import Table from '@/table/Table';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';

import { NON_TERMINATED_STATES } from '../resources/list/constants';
import { providerResourceFacets } from '../resources/list/facets';
import { ProviderResourceActions } from '../resources/list/ProviderResourceActions';
import {
  getResourceAllListColumns,
  resourcesListRequiredFields,
} from '../resources/list/utils';

import { OfferingResourcesFilter } from './OfferingResourcesFilter';

interface OwnProps {
  offering: Offering;
}

interface FilterValues {
  state?: { value: ResourceState; label: string }[];
  include_terminated?: boolean;
  runtime_state?: { value: string; label: string };
}

export const OfferingResourcesList: FunctionComponent<OwnProps> = ({
  ...props
}) => {
  const values = useFilterValues(TABLE_OFFERING_RESOURCE);
  // The list is shown in the provider workspace and in administration; only
  // the former links to the provider's view of a resource.
  const { state } = useCurrentStateAndParams();
  const inProviderWorkspace = isDescendantOf('marketplace-provider', state);
  const filterValues: FilterValues = values;

  const filter = useMemo(() => {
    const filterObj: MarketplaceProviderResourcesListData['query'] =
      selectProviderOfferingResourcesFilter(values);
    if (filterValues?.state) {
      filterObj.state = filterValues.state.map((option) => option.value);
      if (filterValues?.include_terminated) {
        filterObj.state = [...filterObj.state, 'Terminated'];
      }
    } else {
      if (!filterValues?.include_terminated) {
        filterObj.state = NON_TERMINATED_STATES;
      }
    }
    if (filterValues?.runtime_state) {
      filterObj.runtime_state = filterValues.runtime_state.value;
    }
    return {
      offering_uuid: props.offering.uuid,
      ...filterObj,
    };
  }, [props.offering, values]);

  const tableProps = useTable({
    table: TABLE_OFFERING_RESOURCE,
    syncFiltersToURL: true,
    fetchData: createFetcher(marketplaceProviderResourcesList),
    facets: providerResourceFacets,
    filter,
    queryField: 'query',
    mandatoryFields: resourcesListRequiredFields(false),
  });

  return (
    <Table<Resource>
      {...tableProps}
      formId={FILTER_OFFERING_RESOURCE}
      title={translate('Resources')}
      columns={getResourceAllListColumns(true, true, {
        isOfferingScoped: true,
        hasStateColumn: Boolean(tableProps.activeColumns?.state),
        providerUuid: inProviderWorkspace
          ? props.offering.customer_uuid
          : undefined,
      })}
      hasOptionalColumns
      verboseName={translate('offering resources')}
      enableExport={true}
      initialSorting={{ field: 'created', mode: 'desc' }}
      initialPageSize={5}
      hasQuery={true}
      showPageSizeSelector={true}
      rowActions={({ row }) => (
        <ProviderResourceActions resource={row} refetch={tableProps.fetch} />
      )}
      filters={<OfferingResourcesFilter offeringUuid={props.offering.uuid} />}
    />
  );
};
