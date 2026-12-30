import {
  ArrowClockwiseIcon,
  ArrowSquareOutIcon,
  ClockCounterClockwiseIcon,
  DesktopTowerIcon,
  PlayIcon,
  ReceiptIcon,
  StopIcon,
  TerminalWindowIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useEffect, useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  Event,
  InvoiceItemDetail,
  marketplaceResourcesTerminate,
  OpenStackInstance,
  OpenStackNestedSecurityGroup,
  OpenStackNestedVolume,
  Project,
} from 'waldur-js-client';
import { Page, SectionCard } from 'waldur-layout';
import { useManagedMutation } from 'waldur-shell';
import {
  ActionsDropdown,
  Column,
  renderFieldOrDash,
  SimpleTable,
} from 'waldur-table';
import {
  AlertItem,
  Avatar,
  BaseButton,
  Card,
  Code,
  CopyButton,
  LoadingSpinner,
  Menu,
  MenuActionItem,
  NoResult,
  Progress,
  PropertyItem,
  PropertyList,
  StatCardGrid,
  Tabs,
  TextLink,
  Timeline,
  TimelineConnector,
  TimelineContent,
  TimelineIcon,
  TimelineItem,
} from 'waldur-ui';

import { can, MANAGE_POWER, TERMINATE } from '../approval';
import { ProjectPageHeader } from '../components';
import {
  formatGb,
  formatSince,
  formatSize,
  formatWhen,
  useFormatMoney,
} from '../format';
import { portal } from '../links';
import {
  useApprovalRules,
  useMarketplaceResource,
  useResourceInvoiceItems,
  useScopeEvents,
  useTenants,
  useVm,
} from '../queries';
import { navigate, replace, sectionHref, useRoute, vmHref } from '../router';
import {
  isTransitional,
  powerState,
  useVmPower,
  vmProblem,
  vmStatus,
  VmStatusBadge,
} from '../vm';
import { VmAccessDialog } from '../VmAccessDialog';

const DASH = '—';

/** The first day of this month, or of the month before it. */
const monthOf = (offset: 0 | -1) => {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() + offset);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
};

const sumOf = (items?: InvoiceItemDetail[]) =>
  items?.reduce((sum, item) => sum + (Number(item.price) || 0), 0);

/** Restart, Stop or Start, and Connect: what a running VM is used for. */
const HeaderActions = ({
  vm,
  onConnect,
  onAccepted,
  onDelete,
  canPower,
  canDelete,
}: {
  vm: OpenStackInstance;
  onConnect: () => void;
  onAccepted: (pendingLabel: string) => void;
  onDelete: () => void;
  /** Whether the user's roles here let them start, stop and restart it. */
  canPower: boolean;
  /** Whether they let them delete it. */
  canDelete: boolean;
}) => {
  const { start, stop, restart } = useVmPower(vm, onAccepted);
  const power = powerState(vm);
  return (
    <>
      {/* Hidden, not disabled, for someone whose role cannot do it: the
          backend refuses them whatever the VM's state. */}
      {canPower ? (
        <>
          <BaseButton
            size="lg"
            variant="tertiary"
            iconNode={<ArrowClockwiseIcon weight="bold" />}
            label={translate('Restart')}
            onClick={() => restart.mutate(undefined)}
            disabled={!power.canStop}
            disabledReason={power.stopReason}
            pending={restart.isPending}
          />
          {vm.runtime_state === 'SHUTOFF' ? (
            <BaseButton
              size="lg"
              variant="tertiary"
              iconNode={<PlayIcon weight="bold" />}
              label={translate('Start')}
              onClick={() => start.mutate(undefined)}
              disabled={!power.canStart}
              disabledReason={power.startReason}
              pending={start.isPending}
            />
          ) : (
            <BaseButton
              size="lg"
              variant="tertiary"
              iconNode={<StopIcon weight="bold" />}
              label={translate('Stop')}
              onClick={() => stop.mutate(undefined)}
              disabled={!power.canStop}
              disabledReason={power.stopReason}
              pending={stop.isPending}
            />
          )}
        </>
      ) : null}
      <BaseButton
        size="lg"
        variant="primary"
        iconNode={<TerminalWindowIcon weight="bold" />}
        label={translate('Connect')}
        onClick={onConnect}
      />
      {/* Rarely needed, so out of the way: the portal for everything else,
          and Delete, last and on its own. */}
      {vm.marketplace_resource_uuid ? (
        <ActionsDropdown row={vm}>
          <MenuActionItem
            label={translate('Open in the full portal')}
            iconNode={<ArrowSquareOutIcon weight="bold" />}
            action={() =>
              window.open(portal.resource(vm.marketplace_resource_uuid))
            }
          />
          {canDelete ? <Menu.Separator /> : null}
          {canDelete ? (
            <MenuActionItem
              label={translate('Delete…')}
              iconNode={<TrashIcon weight="bold" />}
              iconColor="danger"
              className="text-danger"
              action={onDelete}
              disabled={vm.state !== 'OK'}
              tooltip={
                vm.state === 'OK'
                  ? undefined
                  : translate('Wait until it is ready.')
              }
            />
          ) : null}
        </ActionsDropdown>
      ) : null}
    </>
  );
};

/** Who asked for the VM, who approved it, and its latest events. */
const ActivityList = ({
  events,
  created,
}: {
  events?: Event[];
  created?: { when?: string; by?: string; approvedBy?: string };
}) => {
  const rows = [
    ...(events ?? []).map((event) => ({
      key: event.uuid,
      text: event.message,
      when: event.created,
      by:
        typeof event.context?.user_full_name === 'string'
          ? event.context.user_full_name
          : undefined,
    })),
    ...(created?.when
      ? [
          {
            key: 'created',
            text: [
              created.by
                ? translate('Asked for by {name}', { name: created.by })
                : translate('Created'),
              created.approvedBy
                ? translate('approved by {name}', { name: created.approvedBy })
                : null,
            ]
              .filter(Boolean)
              .join(' · '),
            when: created.when,
            by: created.by,
          },
        ]
      : []),
  ];
  if (!rows.length) {
    return <p className="text-sm text-tertiary">{translate('Nothing yet.')}</p>;
  }
  // The portal's activity timeline (version history, comments): who, when,
  // then what happened.
  return (
    <Timeline aria-label={translate('Recent activity')}>
      {rows.map((row) => (
        <TimelineItem key={row.key}>
          <TimelineConnector />
          <TimelineIcon aria-hidden="true">
            {row.by ? (
              <Avatar name={row.by} size={32} />
            ) : (
              <Avatar size={32} tone="subtle">
                <ClockCounterClockwiseIcon weight="bold" />
              </Avatar>
            )}
          </TimelineIcon>
          <TimelineContent>
            <div className="text-xs text-quaternary">
              {formatWhen(row.when)}
            </div>
            <p className="mt-1 mb-0 text-sm text-secondary">{row.text}</p>
          </TimelineContent>
        </TimelineItem>
      ))}
    </Timeline>
  );
};

/** The VM page's tabs, as their address names them. */
const VM_TABS = ['overview', 'disks', 'network', 'usage', 'activity'];

const volumeColumns: Column<OpenStackNestedVolume>[] = [
  {
    title: translate('Disk'),
    render: ({ row }) => <>{row.name}</>,
  },
  {
    title: translate('Kind'),
    render: ({ row }) => (
      <>{row.bootable ? translate('System disk') : translate('Data disk')}</>
    ),
  },
  {
    title: translate('Size'),
    render: ({ row }) => <>{renderFieldOrDash(formatGb(row.size))}</>,
  },
  {
    title: translate('Type'),
    render: ({ row }) => <>{renderFieldOrDash(row.type_name)}</>,
  },
  {
    title: translate('Device'),
    render: ({ row }) => <>{renderFieldOrDash(row.device)}</>,
  },
];

const securityGroupColumns: Column<OpenStackNestedSecurityGroup>[] = [
  {
    title: translate('Firewall group'),
    render: ({ row }) => <>{row.name}</>,
  },
  {
    title: translate('Description'),
    render: ({ row }) => <>{renderFieldOrDash(row.description)}</>,
  },
  {
    title: translate('Rules'),
    render: ({ row }) => <>{row.rules?.length ?? 0}</>,
  },
];

const eventColumns: Column<Event>[] = [
  {
    title: translate('When'),
    render: ({ row }) => <>{renderFieldOrDash(formatWhen(row.created))}</>,
  },
  {
    title: translate('What happened'),
    render: ({ row }) => <>{row.message}</>,
  },
];

/** The first figure: how long it has been up, or that it is not. */
const statusFigure = (vm: OpenStackInstance) => {
  if (vm.runtime_state === 'ACTIVE') {
    // start_time is when it last started; a VM that never restarted may
    // not report one, and has run since it was created.
    const since = vm.start_time ?? vm.created;
    return {
      label: translate('Running for'),
      value: formatSince(since) ?? DASH,
      footer: translate('Since {when}', { when: formatWhen(since) }),
    };
  }
  if (vm.runtime_state === 'SHUTOFF') {
    return {
      label: translate('Stopped'),
      value: translate('Not running'),
      footer: translate('Start it to use it again.'),
    };
  }
  return {
    label: translate('Status'),
    value: vmStatus(vm)[0],
    footer: translate('Last change {when}', { when: formatWhen(vm.modified) }),
  };
};

/** Under the name: where to reach it, the first thing people look for. */
const VmAddressLine = ({
  vm,
  quotaName,
}: {
  vm: OpenStackInstance;
  quotaName?: string;
}) => {
  const publicAddress = vm.external_ips?.[0];
  const address = publicAddress ?? vm.internal_ips?.[0];
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {address ? (
        <span className="inline-flex items-center gap-1">
          <Code>{address}</Code>
          <CopyButton
            value={address}
            name={translate('Address')}
            label={translate('Copy address')}
            copiedLabel={translate('Copied')}
            iconOnly
          />
          {publicAddress ? null : (
            <span>{translate('(private network only)')}</span>
          )}
        </span>
      ) : (
        <span>{translate('No address yet')}</span>
      )}
      {quotaName ? (
        <span>
          {translate('· on compute quota {name}', { name: quotaName })}
        </span>
      ) : null}
    </span>
  );
};

const VmDetail = ({
  project,
  vm,
  pendingLabel,
  onAccepted,
}: {
  pendingLabel?: string;
  onAccepted: (pendingLabel: string) => void;
  project: Project;
  vm: OpenStackInstance;
}) => {
  const [connecting, setConnecting] = useState(false);
  // The tab is in the address (`vms/<uuid>/disks/`), so a link can open it;
  // switching replaces the address, so Back still leaves the VM.
  const { vmTab } = useRoute();
  const tab = vmTab && VM_TABS.includes(vmTab) ? vmTab : 'overview';
  const selectTab = (value: string) =>
    replace(
      vmHref(project.uuid, vm.uuid, value === 'overview' ? undefined : value),
    );
  const formatMoney = useFormatMoney();
  const resource = useMarketplaceResource(vm.marketplace_resource_uuid);
  const tenants = useTenants(project.uuid);
  const tenant = tenants.data?.find(
    (item) => item.resource_uuid === vm.tenant_uuid,
  );
  const thisMonth = monthOf(0);
  const items = useResourceInvoiceItems(
    vm.marketplace_resource_uuid,
    thisMonth.year,
    thisMonth.month,
  );
  const events = useScopeEvents(resource.data?.url, 20);
  const billedOnItsOwn = (items.data?.length ?? 0) > 0;
  const quotaName = tenant?.name ?? resource.data?.parent_name;

  const order = resource.data?.creation_order;
  const created = {
    when: order?.created ?? vm.created,
    by: order?.created_by_full_name,
    approvedBy: order?.consumer_reviewed_by_full_name,
  };
  const usage = (tenant?.current_usages ?? {}) as Record<string, number>;
  const limits = (tenant?.limits ?? {}) as Record<string, number>;

  const invoiceColumns = useMemo<Column<InvoiceItemDetail>[]>(
    () => [
      {
        title: translate('What was billed'),
        render: ({ row }) => (
          <>{row.name?.split(' / ').pop() ?? renderFieldOrDash(null)}</>
        ),
      },
      {
        title: translate('Quantity'),
        render: ({ row }) => (
          <>
            {renderFieldOrDash(
              row.quantity
                ? `${Number(row.quantity)} ${row.measured_unit ?? ''}`.trim()
                : null,
            )}
          </>
        ),
      },
      {
        title: translate('Cost'),
        className: 'text-right tabular-nums',
        headerClassName: 'text-right',
        render: ({ row }) => <>{renderFieldOrDash(formatMoney(row.price))}</>,
      },
    ],
    [formatMoney],
  );

  const terminate = useManagedMutation({
    mutationFn: () =>
      marketplaceResourcesTerminate({
        path: { uuid: vm.marketplace_resource_uuid },
        body: {
          attributes: { delete_volumes: true, release_floating_ips: true },
        },
      }),
    confirmation: {
      title: translate('Delete {name}?', { name: vm.name }),
      body: translate(
        'Its disks and everything on them are removed, and its public address is released. This cannot be undone.',
      ),
      options: {
        type: 'danger',
        forDeletion: true,
        positiveButton: translate('Delete'),
      },
    },
    closeModal: false,
    successMessage: translate('{name} is being deleted.', { name: vm.name }),
    errorMessage: translate('Could not delete {name}.', { name: vm.name }),
    onSuccess: () => navigate(sectionHref(project.uuid, 'vms')),
  });

  const problem = vmProblem(vm);
  const rules = useApprovalRules(project);

  const overview = (
    <div className="flex flex-col gap-4">
      <StatCardGrid
        spaceless
        stats={[
          statusFigure(vm),
          {
            label: quotaName
              ? translate('Share of {quota}', { quota: quotaName })
              : translate('Share of its compute quota'),
            value: translate('{cores} vCPU · {ram}', {
              cores: vm.cores,
              ram: formatGb(vm.ram),
            }),
            footer:
              limits.cores != null ? (
                <div className="flex flex-col gap-1.5">
                  {/* Segment labels print inside a thin bar: one label
                      for the whole bar reads it to a screen reader. */}
                  <Progress
                    size="sm"
                    max={limits.cores}
                    label={translate(
                      'This VM uses {cores} of {limit} vCPU; all VMs use {used}',
                      {
                        cores: vm.cores,
                        limit: limits.cores,
                        used: usage.cores ?? 0,
                      },
                    )}
                    segments={[
                      { value: vm.cores },
                      {
                        value: Math.max(0, (usage.cores ?? 0) - vm.cores),
                        variant: 'neutral',
                      },
                    ]}
                  />
                  <span>
                    {translate(
                      '{percent}% of its vCPU; {used} of {limit} in use in all',
                      {
                        percent: Math.round((vm.cores / limits.cores) * 100),
                        used: usage.cores ?? 0,
                        limit: limits.cores,
                      },
                    )}
                  </span>
                </div>
              ) : undefined,
          },
        ]}
      />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <SectionCard title={translate('Specifications')}>
          <PropertyList variant="summary">
            <PropertyItem
              label={translate('Size')}
              value={[vm.flavor_name, formatSize(vm.cores, vm.ram)]
                .filter(Boolean)
                .join(' · ')}
            />
            <PropertyItem
              label={translate('System disk')}
              value={formatGb(vm.disk)}
            />
            <PropertyItem
              label={translate('Operating system')}
              value={vm.image_name}
            />
            <PropertyItem
              label={translate('Compute quota')}
              value={tenant?.name ?? resource.data?.parent_name}
            />
            <PropertyItem
              label={translate('Network')}
              value={vm.ports
                ?.map((port) =>
                  [port.subnet_name, port.subnet_cidr]
                    .filter(Boolean)
                    .join(' · '),
                )
                .filter(Boolean)}
            />
            <PropertyItem
              label={translate('Firewall')}
              value={vm.security_groups?.map((group) => group.name)}
            />
            <PropertyItem
              label={translate('Billing')}
              value={
                items.isLoading
                  ? undefined
                  : billedOnItsOwn
                    ? translate('{amount} this month so far', {
                        amount: formatMoney(sumOf(items.data)),
                      })
                    : quotaName
                      ? translate(
                          'No extra charge: billed as part of {quota}',
                          {
                            quota: quotaName,
                          },
                        )
                      : translate(
                          'No extra charge: billed as part of its quota',
                        )
              }
            />
          </PropertyList>
        </SectionCard>
        <SectionCard title={translate('Recent activity')}>
          {events.isLoading ? (
            <LoadingSpinner />
          ) : (
            <ActivityList events={events.data?.slice(0, 4)} created={created} />
          )}
        </SectionCard>
      </div>
    </div>
  );

  return (
    <Page>
      <ProjectPageHeader
        project={project}
        parent={{ section: 'vms', text: translate('Virtual machines') }}
        title={vm.name}
        badge={<VmStatusBadge vm={vm} pendingLabel={pendingLabel} />}
        description={<VmAddressLine vm={vm} quotaName={quotaName} />}
        actions={
          <HeaderActions
            vm={vm}
            onConnect={() => setConnecting(true)}
            onAccepted={onAccepted}
            onDelete={() => terminate.mutate(undefined)}
            canPower={can(rules.data, MANAGE_POWER)}
            canDelete={can(rules.data, TERMINATE)}
          />
        }
      />
      {problem ? (
        <AlertItem
          type="floating"
          variant="error"
          title={translate('{name} has a problem', { name: vm.name })}
          body={problem}
          actions={
            vm.marketplace_resource_uuid ? (
              <BaseButton
                variant="text-primary"
                label={translate('Open in the full portal')}
                onClick={() =>
                  window.open(portal.resource(vm.marketplace_resource_uuid))
                }
              />
            ) : undefined
          }
        />
      ) : null}
      <Tabs
        value={tab}
        onValueChange={selectTab}
        // The design's 24px between groups: the tab strip, then its panel.
        panelsClassName="pt-6"
        items={[
          {
            value: 'overview',
            title: translate('Overview'),
            content: overview,
          },
          {
            value: 'disks',
            title: translate('Disks'),
            count: vm.volumes?.length,
            content: (
              <Card bordered className="overflow-hidden">
                <SimpleTable
                  rows={vm.volumes ?? []}
                  rowKey="uuid"
                  columns={volumeColumns}
                />
              </Card>
            ),
          },
          {
            value: 'network',
            title: translate('Network & firewall'),
            content: (
              <div className="flex flex-col gap-4">
                <SectionCard title={translate('Addresses')}>
                  <PropertyList variant="summary">
                    <PropertyItem
                      label={translate('Public address')}
                      value={vm.external_ips}
                      copyable
                    />
                    <PropertyItem
                      label={translate('Private address')}
                      value={vm.internal_ips}
                      copyable
                    />
                    <PropertyItem
                      label={translate('Network')}
                      value={vm.ports
                        ?.map((port) => port.subnet_name)
                        .filter(Boolean)}
                    />
                  </PropertyList>
                </SectionCard>
                <SectionCard title={translate('Firewall groups')}>
                  <SimpleTable
                    rows={vm.security_groups ?? []}
                    rowKey="url"
                    columns={securityGroupColumns}
                  />
                </SectionCard>
              </div>
            ),
          },
          {
            value: 'usage',
            title: translate('Usage & cost'),
            content: items.isLoading ? (
              <LoadingSpinner />
            ) : items.data?.length ? (
              <SectionCard
                title={translate('Charges')}
                actions={
                  <TextLink to={sectionHref(project.uuid, 'usage')}>
                    {translate('All costs of {project}', {
                      project: project.name,
                    })}
                  </TextLink>
                }
              >
                <SimpleTable
                  rows={items.data}
                  rowKey="uuid"
                  columns={invoiceColumns}
                />
              </SectionCard>
            ) : (
              <NoResult
                icon={<ReceiptIcon weight="bold" size={24} />}
                title={translate('No charges of its own')}
                message={
                  quotaName
                    ? translate(
                        'It is billed as part of {quota}, by the quota\u2019s limits. Usage & billing shows what the project pays.',
                        { quota: quotaName },
                      )
                    : translate(
                        'It is billed as part of its compute quota. Usage & billing shows what the project pays.',
                      )
                }
                actions={
                  <BaseButton
                    variant="tertiary"
                    size="lg"
                    label={translate('Usage & billing')}
                    onClick={() => navigate(sectionHref(project.uuid, 'usage'))}
                  />
                }
              />
            ),
          },
          {
            value: 'activity',
            title: translate('Activity'),
            content: events.isLoading ? (
              <LoadingSpinner />
            ) : events.data?.length ? (
              <Card bordered className="overflow-hidden">
                <SimpleTable
                  rows={events.data}
                  rowKey="uuid"
                  columns={eventColumns}
                />
              </Card>
            ) : (
              <ActivityList created={created} />
            ),
          },
        ]}
      />
      <VmAccessDialog
        vm={connecting ? vm : null}
        projectName={project.name}
        onClose={() => setConnecting(false)}
      />
    </Page>
  );
};

export const VmDetailPage = ({
  project,
  vmUuid,
}: {
  project: Project;
  vmUuid: string;
}) => {
  // After Start, Stop or Restart the backend changes the VM on its own time:
  // say what is happening at once, and check every few seconds until the
  // runtime state moves (or three minutes pass).
  const [pending, setPending] = useState<{
    label: string;
    from: string;
  } | null>(null);
  const vm = useVm(vmUuid, (data) => !!pending || isTransitional(data));
  const runtime = vm.data?.runtime_state;
  useEffect(() => {
    if (pending && runtime !== undefined && runtime !== pending.from) {
      setPending(null);
    }
  }, [pending, runtime]);
  useEffect(() => {
    if (!pending) return undefined;
    const timer = setTimeout(() => setPending(null), 180_000);
    return () => clearTimeout(timer);
  }, [pending]);
  if (vm.isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <LoadingSpinner />
      </div>
    );
  }
  if (!vm.data || vm.data.project_uuid !== project.uuid) {
    return (
      <Page>
        <NoResult
          icon={<DesktopTowerIcon weight="bold" size={24} />}
          title={translate('This virtual machine is not here')}
          message={translate(
            'It may have been deleted, or it belongs to another project.',
          )}
          actions={
            <BaseButton
              variant="tertiary"
              size="lg"
              label={translate('All virtual machines')}
              onClick={() => navigate(sectionHref(project.uuid, 'vms'))}
            />
          }
        />
      </Page>
    );
  }
  return (
    <VmDetail
      project={project}
      vm={vm.data}
      pendingLabel={pending?.label}
      onAccepted={(label) => setPending({ label, from: runtime ?? '' })}
    />
  );
};
