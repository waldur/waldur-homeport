import { useCallback, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Project, projectsList } from 'waldur-js-client';

import {
  useBreakpointUp,
  useMediaQuery,
  usePageBreakpointDown,
} from 'waldur-ui';

import { formatDate, formatDateTime } from '@/core/dateUtils';
import { defaultCurrency } from '@/core/formatCurrency';
import { OrganizationLink } from '@/customer/list/OrganizationLink';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures, ProjectFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { useOrganizationAndProjectAutocompletesForResources } from '@/navigation/sidebar/resources-filter/utils';
import { useTitle } from '@/navigation/title';
import { canSeeProjectBilling } from '@/permissions/projectBillingVisibility';
import { BatchProjectActions } from '@/project/BatchProjectActions';
import { PROJECTS_LIST } from '@/project/constants';
import { GlobalProjectCreateButton } from '@/project/create/GlobalProjectCreateButton';
import { ProjectImportButton } from '@/project/import/ProjectImportButton';
import { ProjectCard } from '@/project/ProjectCard';
import { ProjectEndDateField } from '@/project/ProjectEndDateField';
import { ProjectKindField } from '@/project/ProjectKindField';
import { ProjectLink } from '@/project/ProjectLink';
import { ProjectsListActions } from '@/project/ProjectsListActions';
import { exportProjectTeam, ProjectMembersCount } from '@/project/projectTeam';
import { createFetcher } from '@/table/api';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import { selectProjectsStaffNotesFilter } from '@/table/generated/ProjectsStaffNotesFilter';
import { selectProjectsTeamFilter } from '@/table/generated/ProjectsTeamFilter';
import { SLUG_COLUMN } from '@/table/slug';
import Table from '@/table/Table';
import { Column, DisplayMode } from '@/table/types';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { useUser } from '@/workspace/hooks';
import { isStaffOrSupport } from '@/workspace/selectors';

import { ProjectExpandableRow } from './ProjectExpandableRow';
import { ProjectsListFilter } from './ProjectsListFilter';

const FILTER_FORM_ID = 'affiliationProjectsListFilter';

export const ProjectsList = () => {
  useTitle(translate('Projects'), '', 'browser');

  const stateFilter = useFilterValues(PROJECTS_LIST);
  const user = useUser();
  const showStaffNotes = useSelector(isStaffOrSupport);

  // Sync filter form values to URL when they change

  const filter = useMemo(() => {
    const filterObj: any = {};
    if (stateFilter && stateFilter.customer_uuid) {
      if (Array.isArray(stateFilter.customer_uuid)) {
        filterObj.customer = stateFilter.customer_uuid
          .map((x) => x.uuid)
          .join(',');
      } else {
        filterObj.customer = stateFilter.customer_uuid.uuid;
      }
    }
    if (stateFilter && stateFilter.conceal_finished_projects) {
      filterObj.conceal_finished_projects =
        stateFilter.conceal_finished_projects;
    }
    if (stateFilter && stateFilter.include_terminated) {
      filterObj.include_terminated = stateFilter.include_terminated;
    }
    if (
      stateFilter &&
      stateFilter.is_removed !== undefined &&
      stateFilter.is_removed !== ''
    ) {
      filterObj.is_removed = stateFilter.is_removed;
    }
    if (user) {
      filterObj.user_uuid = user.uuid;
    }
    return {
      ...filterObj,
      ...selectProjectsTeamFilter(stateFilter),
      ...(showStaffNotes && selectProjectsStaffNotesFilter(stateFilter)),
    };
  }, [stateFilter, user, showStaffNotes]);

  const props = useTable({
    table: PROJECTS_LIST,
    syncFiltersToURL: true,
    fetchData: createFetcher(projectsList),
    queryField: 'query',
    filter,
    mandatoryFields: [
      'uuid',
      'name',
      'customer_uuid',
      'customer_name',
      'customer_display_billing_info_in_projects',
      'customer_project_billing_visibility',
      // The grid view's ProjectCard always shows a cost estimation row, while
      // the table column for it only exists when project.estimated_cost is on.
      // Without this the field is never requested and the card renders a
      // fabricated 0 instead of the real estimate.
      'billing_price_estimate',
      'image',
      'grace_period_days',
      'is_removed', // BatchProjectActions
      'is_in_grace_period',
      'effective_end_date',
    ],
  });

  const { syncResourceFilters } =
    useOrganizationAndProjectAutocompletesForResources();

  const onClickDetails = (row) =>
    syncResourceFilters({
      organization: {
        name: row.customer_name,
        uuid: row.customer_uuid,
      },
      project: row,
    });

  const columns: Column<Project>[] = [
    {
      title: translate('Name'),
      orderField: 'name',
      render: ({ row }) => (
        <ProjectLink row={row} onClick={() => onClickDetails(row)} showKind />
      ),

      copyField: (row) => row.name,
      keys: ['name', 'is_industry', 'is_removed'],
      id: 'name',
      export: 'name',
    },
    {
      title: translate('Organization'),
      orderField: 'customer_name',
      render: ({ row }) => (
        <OrganizationLink
          uuid={row.customer_uuid}
          onClick={() =>
            syncResourceFilters({
              organization: {
                uuid: row.customer_uuid,
                name: row.customer_name,
              },
              project: null,
            })
          }
        >
          {row.customer_name}
        </OrganizationLink>
      ),

      keys: ['customer_uuid', 'customer_name'],
      filter: 'customer_uuid',
      inlineFilter: (row) => [
        { name: row.customer_name, uuid: row.customer_uuid },
      ],

      id: 'organization',
      export: 'customer_name',
    },
    {
      title: translate('Organization abbreviation'),
      render: ({ row }) => <>{row.customer_abbreviation || DASH_ESCAPE_CODE}</>,
      optional: true,
      keys: ['customer_abbreviation'],
      id: 'organization_abbreviation',
    },
    {
      title: translate('Resources'),
      render: ({ row }) => <>{row.resources_count || 0}</>,
      keys: ['resources_count', 'marketplace_resource_count'],
      id: 'resources',
      export: (row) => row.resources_count || 0,
    },
    {
      title: translate('Start date'),
      orderField: 'start_date',
      render: ({ row }) => (
        <>{row.start_date ? formatDate(row.start_date) : DASH_ESCAPE_CODE}</>
      ),

      keys: ['start_date'],
      id: 'start_date',
      export: (row) =>
        row.start_date ? formatDate(row.start_date) : DASH_ESCAPE_CODE,
      optional: true,
    },
    {
      title: translate('End date'),
      orderField: 'end_date',
      render: ProjectEndDateField,
      keys: [
        'end_date',
        'grace_period_days',
        'is_in_grace_period',
        'effective_end_date',
      ],
      id: 'end_date',
      export: (row) =>
        row.end_date ? formatDate(row.end_date) : DASH_ESCAPE_CODE,
    },
    {
      title: translate('Created'),
      render: ({ row }) => (
        <>{row.created ? formatDate(row.created) : DASH_ESCAPE_CODE}</>
      ),

      keys: ['created'],
      orderField: 'created',
      id: 'created',
      export: (row) => formatDateTime(row.created),
    },
    {
      title: translate('Members'),
      render: ({ row }) => <ProjectMembersCount team={row.team} />,
      export: (row) => exportProjectTeam(row.team),
      keys: ['uuid', 'team'],
      id: 'team',
    },
    {
      title: translate('Is removed'),
      render: ({ row }) => (
        <>{row.is_removed ? translate('Yes') : translate('No')}</>
      ),
      optional: true,
      filter: 'is_removed',
      keys: ['is_removed'],
      id: 'is_removed',
      export: (row) => (row.is_removed ? translate('Yes') : translate('No')),
    },
    {
      title: translate('Backend ID'),
      render: ({ row }) => <>{row.backend_id || DASH_ESCAPE_CODE}</>,
      optional: true,
      keys: ['backend_id'],
      id: 'backend_id',
    },
    {
      title: translate('UUID'),
      render: ({ row }) => <>{row.uuid}</>,
      optional: true,
      keys: ['uuid'],
      id: 'uuid',
    },
    SLUG_COLUMN as Column<Project>,
  ];

  if (
    isFeatureVisible(ProjectFeatures.estimated_cost) &&
    !isFeatureVisible(MarketplaceFeatures.conceal_prices)
  ) {
    columns.push({
      title: translate('Cost estimation'),
      render: ({ row }) =>
        !canSeeProjectBilling(user, row) ? (
          <>{DASH_ESCAPE_CODE}</>
        ) : (
          <>
            {defaultCurrency(
              (row.billing_price_estimate &&
                row.billing_price_estimate.total) ||
                0,
            )}
          </>
        ),

      keys: ['billing_price_estimate'],
      id: 'cost_estimation',
      export: (row) =>
        !canSeeProjectBilling(user, row)
          ? DASH_ESCAPE_CODE
          : defaultCurrency(
              (row.billing_price_estimate &&
                row.billing_price_estimate.total) ||
                0,
            ),
    });
  }

  if (isFeatureVisible(ProjectFeatures.oecd_fos_2007_code)) {
    columns.push({
      title: translate('OECD FoS code'),
      render: ({ row }) => (
        <>
          {row.oecd_fos_2007_code
            ? `${row.oecd_fos_2007_code}. ${row.oecd_fos_2007_label}`
            : DASH_ESCAPE_CODE}
        </>
      ),

      optional: true,
      keys: ['oecd_fos_2007_code', 'oecd_fos_2007_label'],
      id: 'oecd_fos_code',
      export: (row) =>
        row.oecd_fos_2007_code
          ? `${row.oecd_fos_2007_code}. ${row.oecd_fos_2007_label}`
          : DASH_ESCAPE_CODE,
    });
  }

  if (isFeatureVisible(ProjectFeatures.show_industry_flag)) {
    columns.push({
      title: translate('Industry project'),
      render: ({ row }) => (
        <>{row.is_industry ? translate('Yes') : translate('No')}</>
      ),

      optional: true,
      keys: ['is_industry'],
      id: 'industry_project',
      export: (row) => (row.is_industry ? translate('Yes') : translate('No')),
    });
  }

  if (isFeatureVisible(ProjectFeatures.show_kind_in_create_dialog)) {
    columns.push({
      title: translate('Type'),
      render: ProjectKindField,
      keys: ['kind'],
      id: 'kind',
      export: 'kind',
    });
  }

  // Grid shows 3 cards per row on xl+ screens, 2 cards per row on smaller screens
  // Default to grid view if visible rows fit nicely
  const CARDS_PER_ROW_XL = 3;
  const CARDS_PER_ROW_MD = 2;
  const isXlScreen = useBreakpointUp('xl');
  // On a phone Bulk import moves into the table's menu.
  const isSm = usePageBreakpointDown('sm');
  // Reduce visible rows on shorter viewports (e.g., 13" laptop vs 16" laptop)
  const isShortViewport = useMediaQuery('(max-height: 900px)');
  const VISIBLE_ROWS = isShortViewport ? 2 : 3;
  const gridThreshold = isXlScreen
    ? VISIBLE_ROWS * CARDS_PER_ROW_XL
    : VISIBLE_ROWS * CARDS_PER_ROW_MD;

  const initialModeResolver = useCallback(
    (resultCount: number): DisplayMode =>
      resultCount <= gridThreshold ? 'grid' : 'table',
    [gridThreshold],
  );

  return (
    <Table
      {...props}
      columns={columns}
      formId={FILTER_FORM_ID}
      verboseName={translate('projects')}
      title={translate('Projects')}
      gridClassName="md:grid-cols-2 xl:grid-cols-3"
      initialModeResolver={initialModeResolver}
      gridItem={({ row }) => (
        <ProjectCard
          project={row}
          onClickDetails={() => onClickDetails(row)}
          refetch={props.fetch}
        />
      )}
      hoverShadow={{ grid: false }}
      hasQuery={true}
      showPageSizeSelector={true}
      enableExport={true}
      expandableRow={ProjectExpandableRow}
      filters={<ProjectsListFilter />}
      filter={filter}
      standalone
      hasOptionalColumns
      tableActions={
        <>
          {!isSm && <ProjectImportButton refetch={props.fetch} />}
          <GlobalProjectCreateButton refetch={props.fetch} />
        </>
      }
      dropdownActions={
        isSm ? (
          <ProjectImportButton refetch={props.fetch} asDropdownItem />
        ) : undefined
      }
      rowActions={({ row }) => (
        <ProjectsListActions project={row} refetch={props.fetch} />
      )}
      enableMultiSelect
      multiSelectActions={BatchProjectActions}
    />
  );
};
