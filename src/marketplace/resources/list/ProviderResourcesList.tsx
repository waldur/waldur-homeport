import React, { FunctionComponent, useMemo } from 'react';
import {
  marketplaceProviderResourcesList,
  MarketplaceProviderResourcesListData,
  ProviderOfferingDetails as Offering,
  Project,
  Resource,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { BackendIdTip } from '@/core/BackendIdTip';
import { formatDateTime } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { Option } from '@/marketplace/common/registry';
import { RESOURCE_QUOTA_FIELDS } from '@/marketplace/resources/details/ResourceComponentItem';
import { ResourceFlags } from '@/marketplace/resources/details/ResourceFlags';
import { ExpandableResourceSummary } from '@/marketplace/resources/list/ExpandableResourceSummary';
import { ResourceTerminationDateField } from '@/marketplace/resources/list/ResourceTerminationDateField';
import { ResourceMultiSelectAction } from '@/marketplace/resources/mass-actions/ResourceMultiSelectAction';
import { Category } from '@/marketplace/types';
import { useModal } from '@/modal/actions';
import { createFetcher } from '@/table/api';
import { BooleanField } from '@/table/BooleanField';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { useCustomer } from '@/workspace/hooks';
import { Customer } from '@/workspace/types';

import { ApiKeyCountsField } from './ApiKeyCountsField';
import {
  NON_TERMINATED_STATES,
  PROVIDER_RESOURCES_LIST_FILTER_FORM_ID,
  TABLE_PUBLIC_RESOURCE,
} from './constants';
import { EndDateTooltip } from './EndDateTooltip';
import { providerResourceFacets } from './facets';
import { ProviderResourceActions } from './ProviderResourceActions';
import { ProviderResourcesFilter } from './ProviderResourcesFilter';
import { PublicResourcesLimits } from './PublicResourcesLimits';
import {
  getResourceStateExport,
  isStateShownAsPaused,
  ResourceStateField,
} from './ResourceStateField';
import { getStates } from './ResourceStateFilter';

interface ResourceFilter {
  state?: Option[];
  organization?: Customer;
  project?: Project;
  category?: Category;
  offering?: Offering;
  parent_offering?: Offering;
  include_terminated?: boolean;
  paused?: boolean;
  downscaled?: boolean;
  restrict_member_access?: boolean;
}

const ResourceDetailsDialog = lazyComponent(() =>
  import('../details/popup/ResourceDetailsDialog').then((module) => ({
    default: module.ResourceDetailsDialog,
  })),
);

const ResourceField = ({ row, hasStateColumn }) => {
  const { openDialog } = useModal();
  const callback = () => {
    openDialog(ResourceDetailsDialog, {
      resolve: { resource: row },
    });
  };
  return (
    <div className="flex items-center gap-1">
      <BaseButton
        variant="tertiary-ghost"
        className="text-brand-secondary hover:underline font-normal"
        onClick={callback}
        label={row.name || row.offering_name}
        size="lg"
      />
      <BackendIdTip backendId={row.backend_id} />
      <EndDateTooltip
        end_date={row.resource_effective_end_date}
        state={row.state}
      />
      <ResourceFlags
        resource={row}
        hidePaused={hasStateColumn && isStateShownAsPaused(row)}
      />
    </div>
  );
};

const ProviderExpandableResourceSummary: FunctionComponent<{
  row: Resource;
}> = (props) => <ExpandableResourceSummary {...props} context="provider" />;

const TableComponent: FunctionComponent<any> = (props) => {
  React.useEffect(() => {
    props.resetPagination();
  }, [props.filter]);
  const columns: Column<Resource>[] = [
    {
      title: translate('Name'),
      render: ({ row }) => (
        <ResourceField
          row={row}
          hasStateColumn={Boolean(props.activeColumns?.state)}
        />
      ),
      copyField: (row) => row.name || row.offering_name,
      orderField: 'name',
      id: 'name',
      export: 'name',
      keys: ['name', 'backend_id', 'uuid'],
    },
    {
      title: translate('Resource UUID'),
      id: 'uuid',
      keys: ['uuid'],
      render: ({ row }) => <>{row.uuid}</>,
      export: 'uuid',
      optional: true,
    },
    {
      title: translate('Offering'),
      render: ({ row }) => <>{row.offering_name}</>,
      export: 'offering_name',
      keys: ['offering_name'],
      id: 'offering_name',
    },
    {
      title: translate('Client organization'),
      render: ({ row }) => <>{row.customer_name}</>,
      filter: 'organization',
      inlineFilter: (row) => ({
        name: row.customer_name,
        uuid: row.customer_uuid,
      }),
      keys: ['customer_name'],
      export: 'customer_name',
      id: 'customer_name',
    },
    {
      title: translate('Project'),
      render: ({ row }) => <>{row.project_name}</>,
      keys: ['project_name'],
      filter: 'project_name',
      orderField: 'project_name',
      inlineFilter: (row) => ({
        name: row.project_name,
        uuid: row.project_uuid,
      }),
      export: 'project_name',
      id: 'project_name',
    },
    {
      title: translate('Category'),
      render: ({ row }) => <>{row.category_title}</>,
      filter: 'category',
      inlineFilter: (row) => ({
        title: row.category_title,
        uuid: row.category_uuid,
      }),
      keys: ['category_title', 'category_uuid'],
      export: 'category_title',
      id: 'category_title',
    },
    {
      title: translate('Plan'),
      render: ({ row }) => <>{renderFieldOrDash(row.plan_name)}</>,
      export: 'plan_name',
      keys: ['plan_name'],
      optional: true,
      id: 'plan',
    },
    {
      title: translate('Limits'),
      render: PublicResourcesLimits,
      export: (row) => JSON.stringify(row.limits),
      keys: ['limits'],
      exportKeys: ['limits'],
      optional: true,
      id: 'limits',
    },
    {
      title: translate('Effective ID'),
      render: ({ row }) => <>{renderFieldOrDash(row.effective_id)}</>,
      export: 'effective_id',
      optional: true,
      keys: ['effective_id'],
      id: 'effective_id',
    },
    {
      title: translate('Backend ID'),
      render: ({ row }) => <>{renderFieldOrDash(row.backend_id)}</>,
      export: 'backend_id',
      optional: true,
      keys: ['backend_id'],
      id: 'backend_id',
    },
    {
      title: translate('Requested downscaling'),
      render: ({ row }) => <BooleanField value={row.downscaled} />,
      filter: 'downscaled',
      inlineFilter: () => true,
      export: 'downscaled',
      keys: ['downscaled'],
      exportKeys: ['downscaled'],
      optional: true,
      id: 'downscaled',
    },
    {
      title: translate('Restrict member access'),
      render: ({ row }) => <BooleanField value={row.restrict_member_access} />,
      filter: 'restrict_member_access',
      inlineFilter: () => true,
      export: 'restrict_member_access',
      keys: ['restrict_member_access'],
      exportKeys: ['restrict_member_access'],
      optional: true,
      id: 'restrict_member_access',
    },
    {
      title: translate('Requested pausing'),
      render: ({ row }) => <BooleanField value={row.paused} />,
      filter: 'paused',
      inlineFilter: () => true,
      export: 'paused',
      keys: ['paused'],
      exportKeys: ['paused'],
      optional: true,
      id: 'paused',
    },
    {
      title: translate('API keys'),
      render: ({ row }) => (
        <ApiKeyCountsField
          counts={row.api_key_counts}
          providerUuid={props.providerUuid}
          resourceUuid={row.uuid}
        />
      ),
      export: (row) => JSON.stringify(row.api_key_counts ?? {}),
      exportKeys: ['api_key_counts'],
      keys: ['api_key_counts'],
      optional: true,
      id: 'api_key_counts',
    },
    {
      title: translate('Created at'),
      render: ({ row }) => formatDateTime(row.created),
      orderField: 'created',
      export: (row) => formatDateTime(row.created),
      exportKeys: ['created'],
      id: 'created',
      keys: ['created'],
    },
    {
      title: translate('Termination date'),
      render: ({ row }) => <ResourceTerminationDateField row={row} />,
      orderField: 'end_date',
      id: 'end_date',
      keys: ['end_date', 'resource_effective_end_date'],
      optional: !isFeatureVisible(MarketplaceFeatures.show_resource_end_date),
      export: (row) => row.resource_effective_end_date,
      exportKeys: ['resource_effective_end_date'],
    },
    {
      title: translate('State'),
      render: ({ row }) => (
        <ResourceStateField resource={row} shape="pill" tone="outline" />
      ),
      filter: 'state',
      orderField: 'state',
      inlineFilter: (row) => getStates().filter((op) => op.value === row.state),
      id: 'state',
      keys: ['state', 'backend_metadata', 'paused', 'offering_plugin_options'],
      export: getResourceStateExport,
    },
  ];

  return (
    <Table
      {...props}
      columns={columns}
      verboseName={translate('Resources')}
      title={translate('Resources')}
      enableExport={true}
      initialSorting={{ field: 'created', mode: 'desc' }}
      hasQuery={true}
      hasOptionalColumns
      showPageSizeSelector={true}
      expandableRow={ProviderExpandableResourceSummary}
      rowActions={({ row }) => (
        <ProviderResourceActions resource={row} refetch={props.fetch} />
      )}
      enableMultiSelect={true}
      multiSelectActions={ResourceMultiSelectAction}
    />
  );
};

const TableOptions = {
  table: TABLE_PUBLIC_RESOURCE,
  fetchData: createFetcher(marketplaceProviderResourcesList),
  facets: providerResourceFacets,
  queryField: 'query',
  initialFilters: {
    state: getStates().filter((state) => state.value !== 'Terminated'),
  },
};

const mandatoryFields: MarketplaceProviderResourcesListData['query']['field'] =
  [
    'uuid', // Almost all actions
    'name', // Almost all actions
    'url', // CreateRobotAccountAction
    'customer_uuid', // ReportUsageAction, SetBackendIdAction
    'customer_name', // ShowUsageAction, ReportUsageAction
    'project_uuid', // CreateRobotAccountAction
    'project_name', // ShowUsageAction, ReportUsageAction
    'offering_uuid', // ShowUsageAction, ReportUsageAction
    'provider_uuid', // CreateRobotAccountAction
    'offering_plugin_options', // CreateRobotAccountAction
    'offering_account_settings', // CreateRobotAccountAction
    'backend_id', // ShowUsageAction, ReportUsageAction, SetBackendIdAction
    'is_usage_based', // Expandable view, ShowUsageAction, ReportUsageAction
    'is_limit_based', // Expandable view, ShowUsageAction, ReportUsageAction
    // Expandable view; display_limits and prepaid_total_component_types are
    // not in the SDK's field enum yet (see ResourceDisplayLimits)
    ...(RESOURCE_QUOTA_FIELDS as NonNullable<
      MarketplaceProviderResourcesListData['query']['field']
    >),
    'state', // Almost all actions
    'slug', // SetSlugAction
    'end_date', // EditResourceEndDateByProviderAction
    'resource_effective_end_date', // Termination date column (grace-aware)
    'project_end_date', // Resource details popup
    'project_effective_end_date', // Resource details popup (grace period display)
    'terminated_at', // Resource details popup
    'resource_type', // TerminateAction
    'paused', // ResourceFlags inline badge
    'downscaled', // ResourceFlags inline badge
    'restrict_member_access', // ResourceFlags inline badge
    'usage_limit_restriction', // ResourceFlags tooltip
    'attributes', // ResourceFlags tooltip (who set the flag)
    'is_in_grace_period', // ResourceFlags inline badge
    'grace_period_end_date', // ResourceFlags in-grace tooltip
  ];

export const ProviderResourcesList: FunctionComponent = () => {
  const customer = useCustomer();
  const values = useFilterValues(TABLE_PUBLIC_RESOURCE);
  const filterValues: ResourceFilter = values;

  const filter = useMemo(() => {
    const filterObj: MarketplaceProviderResourcesListData['query'] = {};

    filterObj.offering_billable = true;

    if (customer) {
      filterObj.provider_uuid = customer.uuid;
    }
    if (filterValues?.offering?.uuid) {
      filterObj.offering_uuid = [filterValues.offering.uuid];
    }
    if (filterValues?.parent_offering) {
      filterObj.parent_offering_uuid = filterValues.parent_offering.uuid;
    }
    if (filterValues?.state) {
      filterObj.state = filterValues.state.map((option) => option.value as any);
      if (filterValues?.include_terminated) {
        filterObj.state = [...filterObj.state, 'Terminated'];
      }
    } else {
      if (!filterValues?.include_terminated) {
        filterObj.state = NON_TERMINATED_STATES;
      }
    }
    if (filterValues?.organization) {
      filterObj.customer_uuid = filterValues.organization.uuid;
    }
    if (filterValues?.project) {
      filterObj.project_uuid = filterValues.project.uuid;
    }
    if (filterValues?.category) {
      filterObj.category_uuid = filterValues.category.uuid;
    }
    if (filterValues?.paused) {
      filterObj.paused = true;
    }
    if (filterValues?.downscaled) {
      filterObj.downscaled = true;
    }
    if (filterValues?.restrict_member_access) {
      filterObj.restrict_member_access = true;
    }
    return filterObj;
  }, [customer, filterValues]);

  const tableProps = useTable({ ...TableOptions, filter, mandatoryFields });

  return (
    <TableComponent
      {...tableProps}
      formId={PROVIDER_RESOURCES_LIST_FILTER_FORM_ID}
      filters={<ProviderResourcesFilter />}
      providerUuid={customer?.uuid}
    />
  );
};
