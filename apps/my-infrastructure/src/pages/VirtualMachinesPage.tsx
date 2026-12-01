import {
  ArrowSquareOutIcon,
  KeyIcon,
  MagnifyingGlassIcon,
  PlayIcon,
  PlusIcon,
  StopIcon,
} from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { OpenStackInstance, Project, Resource } from 'waldur-js-client';
import {
  ActionsDropdown,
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
  EmptyState,
  Input,
  InputGroup,
  LoadingSpinner,
  MenuActionItem,
  SegmentedControl,
} from 'waldur-ui';

import { can, MANAGE_POWER } from '../approval';
import { PageHeader } from '../components';
import { formatGb, formatSize } from '../format';
import { portalResourceUrl } from '../links';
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
            window.open(portalResourceUrl(row.marketplace_resource_uuid))
          }
        />
      ) : null}
    </ActionsDropdown>
  );
};

/** A row's state: the VM's, or what a request waits for. */
const RowStatus = ({ row }: { row: VmListRow }) =>
  row.kind === 'vm' ? (
    <VmStatusBadge vm={row.vm} />
  ) : (
    <Badge
      variant={
        row.request.order_in_progress?.state === 'executing'
          ? 'info'
          : 'warning'
      }
      shape="pill"
      hasBullet
      className="shrink-0 whitespace-nowrap"
    >
      {waitingFor(row.request.order_in_progress?.state)}
    </Badge>
  );

/** The second line under a request's name. */
const requestedBy = (request: Resource) => {
  const by =
    request.order_in_progress?.created_by_full_name ||
    request.order_in_progress?.created_by_username;
  return by ? translate('Requested by {name}', { name: by }) : undefined;
};

const getColumns = (showQuota: boolean): Column<VmListRow>[] => [
  {
    title: translate('Name'),
    render: ({ row }) => {
      const problem = row.kind === 'vm' ? vmProblem(row.vm) : undefined;
      return (
        <div className="flex min-w-0 flex-col">
          <AppLink
            to={
              row.kind === 'vm'
                ? vmHref(row.vm.project_uuid, row.vm.uuid)
                : requestedVmHref(row.request.project_uuid, row.request.uuid)
            }
            className="font-medium text-primary hover:underline"
          >
            {row.name}
          </AppLink>
          <span className="text-xs text-tertiary">
            {row.kind === 'vm' ? row.vm.image_name : requestedBy(row.request)}
          </span>
          {/* An error is a dead end without its reason: show it here. */}
          {problem ? (
            <span
              className="max-w-80 truncate text-xs text-danger"
              title={problem}
            >
              {problem}
            </span>
          ) : null}
          {/* On a phone the Status column is off to the right: the state is
              what people scan for, so it rides along with the name. */}
          <span className="mt-1 md:hidden">
            <RowStatus row={row} />
          </span>
        </div>
      );
    },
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
        <div className="flex flex-col">
          <span>{formatSize(row.vm.cores, row.vm.ram)}</span>
          <span className="text-xs text-tertiary">
            {[
              row.vm.flavor_name,
              row.vm.disk
                ? translate('{size} disk', { size: formatGb(row.vm.disk) })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      ) : (
        <>{renderFieldOrDash(null)}</>
      ),
  },
  {
    title: translate('Address'),
    width: '170px',
    render: ({ row }) => {
      if (row.kind !== 'vm') return <>{renderFieldOrDash(null)}</>;
      const publicAddress = row.vm.external_ips?.[0];
      const address = publicAddress ?? row.vm.internal_ips?.[0];
      if (!address) return <>{renderFieldOrDash(null)}</>;
      return (
        <div className="flex flex-col">
          <span className="inline-flex items-center gap-1">
            {address}
            <CopyButton
              value={address}
              name={translate('Address')}
              label={translate('Copy address')}
              copiedLabel={translate('Copied')}
              iconOnly
            />
          </span>
          <span className="text-xs text-tertiary">
            {publicAddress ? translate('Public') : translate('Private only')}
          </span>
        </div>
      );
    },
  },
  {
    title: translate('Status'),
    width: '150px',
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
  const groupOptions = [
    { value: 'all', label: `${GROUP_LABELS.all()} ${allRows.length}` },
    ...STATUS_GROUPS.filter((item) => counts[item] > 0 || item === group).map(
      (item) => ({
        value: item,
        label: `${GROUP_LABELS[item]()} ${counts[item]}`,
      }),
    ),
  ];
  const filtering = Boolean(search.trim()) || group !== 'all';

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <InputGroup
          className="w-full sm:w-80"
          start={<MagnifyingGlassIcon aria-hidden="true" weight="bold" />}
        >
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={translate('Search by name, address or OS')}
            aria-label={translate('Search virtual machines')}
          />
        </InputGroup>
        <SegmentedControl
          value={group}
          onValueChange={(value: string) =>
            setGroup(value as StatusGroup | 'all')
          }
          options={groupOptions}
        />
      </div>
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
        hasActionBar={false}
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
    <div className="flex flex-1 flex-col gap-6 p-6">
      <PageHeader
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
            <EmptyState
              title={translate('No compute quota yet')}
              message={translate(
                'Virtual machines run on a compute quota, and this project has none. Ask your service provider to add it.',
              )}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
};
