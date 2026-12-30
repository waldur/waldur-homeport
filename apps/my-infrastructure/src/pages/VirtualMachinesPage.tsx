import {
  ArrowSquareOutIcon,
  GaugeIcon,
  KeyIcon,
  PlayIcon,
  PlusIcon,
  StopIcon,
} from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { OpenStackInstance, Project, Resource } from 'waldur-js-client';
import { Page } from 'waldur-layout';
import {
  ActionsDropdown,
  CellHint,
  Column,
  renderFieldOrDash,
  Table,
  useRowsTable,
} from 'waldur-table';
import {
  AppLink,
  Badge,
  BaseButton,
  Card,
  CardContent,
  CopyButton,
  LoadingSpinner,
  MenuActionItem,
  NoResult,
  TabNav,
} from 'waldur-ui';

import { can, MANAGE_POWER } from '../approval';
import { ProjectPageHeader } from '../components';
import { formatGb, formatSize } from '../format';
import { portal } from '../links';
import {
  useApprovalRules,
  useProjectVms,
  useRequestedVms,
  useTenants,
} from '../queries';
import { navigate, newVmHref, requestedVmHref, vmHref } from '../router';
import {
  powerState,
  useVmPower,
  vmProblem,
  VmStatusBadge,
  waitingFor,
} from '../vm';
import { VmAccessDialog } from '../VmAccessDialog';
import {
  buildRows,
  countGroups,
  filterRows,
  STATUS_GROUPS,
  StatusGroup,
  VmListRow,
} from '../vmList';

const NO_ROWS: VmListRow[] = [];

const GROUP_LABELS: Record<StatusGroup | 'all', () => string> = {
  all: () => translate('All'),
  running: () => translate('Running'),
  stopped: () => translate('Stopped'),
  changing: () => translate('Changing'),
  error: () => translate('Error'),
  requested: () => translate('Requested'),
};

const VmActions = ({
  row,
  onAccess,
  canPower,
}: {
  row: OpenStackInstance;
  onAccess: (vm: OpenStackInstance) => void;
  /** Whether the user's roles here let them start and stop VMs. */
  canPower: boolean;
}) => {
  const { start, stop } = useVmPower(row);
  const power = powerState(row);

  return (
    <ActionsDropdown row={row}>
      <MenuActionItem
        label={translate('How to access')}
        iconNode={<KeyIcon weight="bold" />}
        action={() => onAccess(row)}
      />
      {!canPower ? null : row.runtime_state === 'SHUTOFF' ? (
        <MenuActionItem
          label={translate('Start')}
          iconNode={<PlayIcon weight="bold" />}
          action={() => start.mutate(undefined)}
          disabled={!power.canStart}
          tooltip={power.canStart ? undefined : power.startReason}
        />
      ) : (
        <MenuActionItem
          label={translate('Stop')}
          iconNode={<StopIcon weight="bold" />}
          iconColor="danger"
          action={() => stop.mutate(undefined)}
          disabled={!power.canStop}
          tooltip={power.canStop ? undefined : power.stopReason}
        />
      )}
      {row.marketplace_resource_uuid ? (
        <MenuActionItem
          label={translate('Open in the full portal')}
          iconNode={<ArrowSquareOutIcon weight="bold" />}
          action={() =>
            window.open(portal.resource(row.marketplace_resource_uuid))
          }
        />
      ) : null}
    </ActionsDropdown>
  );
};

/** A request's state: what it waits for. */
const RequestStatus = ({ request }: { request: Resource }) => (
  <Badge
    variant={
      request.order_in_progress?.state === 'executing' ? 'info' : 'warning'
    }
    shape="pill"
    className="shrink-0 whitespace-nowrap"
  >
    {waitingFor(request.order_in_progress?.state)}
  </Badge>
);

/** Who asked for a request, for the hint beside its state. */
const requestedBy = (request: Resource) => {
  const by =
    request.order_in_progress?.created_by_full_name ||
    request.order_in_progress?.created_by_username;
  return by ? translate('Requested by {name}', { name: by }) : undefined;
};

/** A row's state: the VM's, or what a request waits for. An error's reason
 * and who asked for a request sit behind the info icon. */
const RowStatus = ({ row }: { row: VmListRow }) =>
  row.kind === 'vm' ? (
    <CellHint hint={vmProblem(row.vm)}>
      <VmStatusBadge vm={row.vm} />
    </CellHint>
  ) : (
    <CellHint hint={requestedBy(row.request)}>
      <RequestStatus request={row.request} />
    </CellHint>
  );

const getColumns = (showQuota: boolean): Column<VmListRow>[] => [
  {
    title: translate('Name'),
    render: ({ row }) => (
      <div className="flex min-w-0 flex-col">
        <AppLink
          to={
            row.kind === 'vm'
              ? vmHref(row.vm.project_uuid, row.vm.uuid)
              : requestedVmHref(row.request.project_uuid, row.request.uuid)
          }
          className="truncate text-primary hover:underline"
        >
          {row.name}
        </AppLink>
        {/* On a phone the Status column is off to the right: the state is
            what people scan for, so it rides along with the name. */}
        <span className="mt-1 md:hidden">
          <RowStatus row={row} />
        </span>
      </div>
    ),
  },
  {
    title: translate('Operating system'),
    render: ({ row }) => (
      <>{renderFieldOrDash(row.kind === 'vm' ? row.vm.image_name : null)}</>
    ),
  },
  ...(showQuota
    ? [
        {
          title: translate('Compute quota'),
          render: ({ row }: { row: VmListRow }) => (
            <>{renderFieldOrDash(row.quotaName)}</>
          ),
        },
      ]
    : []),
  {
    title: translate('Size'),
    render: ({ row }) =>
      row.kind === 'vm' ? (
        <CellHint
          hint={
            [
              row.vm.flavor_name,
              row.vm.disk
                ? translate('{size} disk', { size: formatGb(row.vm.disk) })
                : null,
            ]
              .filter(Boolean)
              .join(' · ') || undefined
          }
        >
          {formatSize(row.vm.cores, row.vm.ram)}
        </CellHint>
      ) : (
        <>{renderFieldOrDash(null)}</>
      ),
  },
  {
    title: translate('Address'),
    width: '190px',
    render: ({ row }) => {
      if (row.kind !== 'vm') return <>{renderFieldOrDash(null)}</>;
      const publicAddress = row.vm.external_ips?.[0];
      const address = publicAddress ?? row.vm.internal_ips?.[0];
      if (!address) return <>{renderFieldOrDash(null)}</>;
      return (
        <span className="inline-flex items-center gap-1">
          <CellHint
            hint={
              publicAddress ? translate('Public') : translate('Private only')
            }
          >
            {address}
          </CellHint>
          <CopyButton
            value={address}
            name={translate('Address')}
            label={translate('Copy address')}
            copiedLabel={translate('Copied')}
            iconOnly
          />
        </span>
      );
    },
  },
  {
    title: translate('Status'),
    width: '190px',
    render: ({ row }) => <RowStatus row={row} />,
  },
];

/**
 * Every VM of the project, and every request for one, in one list to
 * search and filter. The project's VMs are fetched whole (tens, not
 * thousands) so the counts per status are exact and the list follows a VM
 * through Stop and Start without a reload.
 */
const ProjectVms = ({
  project,
  tenants,
}: {
  project: Project;
  tenants: Resource[];
}) => {
  const [access, setAccess] = useState<OpenStackInstance | null>(null);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState<StatusGroup | 'all'>('all');
  const rules = useApprovalRules(project);
  const canPower = can(rules.data, MANAGE_POWER);
  const vms = useProjectVms(project.uuid);
  const requests = useRequestedVms(project.uuid);

  // Both before any row: requests arriving later would push the list down.
  const ready = !!vms.data && !requests.isLoading;
  const allRows = useMemo(
    () =>
      ready
        ? buildRows(
            vms.data,
            requests.data ?? [],
            new Map(
              tenants.map((tenant) => [tenant.resource_uuid, tenant.name]),
            ),
          )
        : NO_ROWS,
    [ready, vms.data, requests.data, tenants],
  );
  const counts = useMemo(() => countGroups(allRows), [allRows]);
  const rows = useMemo(
    () => filterRows(allRows, search, group),
    [allRows, search, group],
  );
  const tableProps = useRowsTable(
    `my-infrastructure-vms-${project.uuid}`,
    rows,
    `${vms.dataUpdatedAt}-${requests.dataUpdatedAt}-${search}-${group}`,
  );

  const columns = useMemo(() => getColumns(tenants.length > 1), [tenants]);
  const rowActions = useMemo(
    () =>
      ({ row }: { row: VmListRow }) =>
        row.kind === 'vm' ? (
          <VmActions row={row.vm} onAccess={setAccess} canPower={canPower} />
        ) : null,
    [canPower],
  );

  // A status with nothing in it is not worth a button, unless it is the one
  // selected.
  const groupTabs = [
    { key: 'all' as const, count: allRows.length },
    ...STATUS_GROUPS.filter((item) => counts[item] > 0 || item === group).map(
      (item) => ({ key: item, count: counts[item] }),
    ),
  ].map((tab) => ({
    key: tab.key,
    title: GROUP_LABELS[tab.key](),
    count: tab.count,
    active: group === tab.key,
    onClick: () => setGroup(tab.key),
  }));
  const filtering = Boolean(search.trim()) || group !== 'all';

  return (
    <section className="flex flex-col gap-4">
      <Table
        {...tableProps}
        // Column pinning is for wide data tables; here it is noise.
        toggleColumnPin={undefined}
        columns={columns}
        rowActions={rowActions}
        rowKey="key"
        loading={!ready || tableProps.loading}
        initialPageSize={25}
        verboseName={translate('virtual machines')}
        // Columns run to the card's edges: no side padding inside the card.
        fullWidth
        hideTitle
        // The table's own search, in its toolbar inside the card, as every
        // portal list has it; the page filters the rows it holds.
        hasQuery
        query={search}
        setQuery={setSearch}
        showPageSizeSelector={false}
        // The status groups: lists of one table, as tabs in its card.
        nav={
          // As the portal's TableNav draws a table's tabs: the card header
          // draws the line under them.
          <TabNav
            items={groupTabs}
            className="min-w-0 grow pt-3"
            scrollable
            bordered={false}
          />
        }
        minHeight="auto"
        emptyMessage={
          filtering
            ? translate('Nothing matches. Clear the search or choose All.')
            : translate('No virtual machines yet.')
        }
      />
      <VmAccessDialog
        vm={access}
        projectName={project.name}
        onClose={() => setAccess(null)}
      />
    </section>
  );
};

export const VirtualMachinesPage = ({ project }: { project: Project }) => {
  const tenants = useTenants(project.uuid);
  const hasQuota = !!tenants.data?.length;
  return (
    <Page>
      <ProjectPageHeader
        project={project}
        title={translate('Virtual machines')}
        description={translate(
          'Every VM of {project}, and the ones asked for.',
          {
            project: project.name,
          },
        )}
        actions={
          hasQuota ? (
            <BaseButton
              variant="primary"
              iconNode={<PlusIcon weight="bold" />}
              label={translate('New virtual machine')}
              size="lg"
              onClick={() => navigate(newVmHref(project.uuid))}
            />
          ) : null
        }
      />
      {tenants.isLoading ? (
        <LoadingSpinner />
      ) : hasQuota ? (
        <ProjectVms project={project} tenants={tenants.data} />
      ) : (
        <Card>
          <CardContent>
            <NoResult
              icon={<GaugeIcon weight="bold" size={24} />}
              title={translate('No compute quota yet')}
              message={translate(
                'Virtual machines run on a compute quota, and this project has none. Ask your service provider to add it.',
              )}
              noAction
            />
          </CardContent>
        </Card>
      )}
    </Page>
  );
};
