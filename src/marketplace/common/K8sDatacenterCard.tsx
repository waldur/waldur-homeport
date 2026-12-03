import { PlusCircleIcon } from '@phosphor-icons/react';
import React from 'react';

import {
  AccordionCard,
  AlertItem,
  Badge,
  BaseButton,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { SelectField } from '@/form';
import { FormGroup } from '@/form';
import { translate } from '@/i18n';
import { SimpleTable } from '@/table/SimpleTable';
import { renderFieldOrDash } from '@/table/utils';

import {
  CommonFlavorSource,
  DatacenterConfiguration,
  DatacenterNodeGroup,
  K8sClusterTopology,
  calculateDatacenterResources,
  getControllerNodesCount,
  getFirewallMode,
  getFirewallNodesCount,
  getLoadBalancerMode,
  getLoadBalancerNodesCount,
  getDefaultDatacenterDiskConfig,
  getNewNodeGroupId,
  K8sDefaultConfiguration,
  isCustomerVpc,
  getNodeGroupProfileLabel,
} from './k8s-types';
import { K8sNodeGroupCard } from './K8sNodeGroupCard';
import { K8sVpcPicker } from './K8sVpcPicker';

interface DatacenterCardProps {
  datacenter: DatacenterConfiguration;
  index: number;
  topology: K8sClusterTopology;
  onUpdate?: (updatedDatacenter: DatacenterConfiguration) => void;
  availableInfrastructures?: any[];
  loadingInfrastructures?: boolean;
  // The customer picks one of the project's VPCs (customer_vpc).
  projectUuid?: string;
  usedVpcUuids?: string[];
  defaultConfigs?: K8sDefaultConfiguration;
  loadBalancer: boolean;
  firewall?: boolean;
  // The provider fixed the site: its name is shown instead of a selector.
  fixedSite?: boolean;
  // On fixed sites: the flavors every site has, the only ones to pick from.
  commonFlavors?: CommonFlavorSource;
  // The node groups are edited on every site at once (fixed sites, several).
  sharedNodeGroups?: boolean;
  // Workers per site: the form's own section sets the nodes.
  hideNodeGroups?: boolean;
  // The datacenter whose node groups this one repeats; shown read-only.
  mirrorOf?: string;
  // The node groups are shown but cannot be changed here.
  readOnly?: boolean;
}

const getNodeGroupColumns = () => [
  {
    title: translate('Node group'),
    render: ({ row }: { row: DatacenterNodeGroup & { n: number } }) => (
      <>{translate('Node group #{n}', { n: row.n })}</>
    ),
  },
  {
    title: translate('Profile'),
    render: ({ row }: { row: DatacenterNodeGroup }) => (
      <>{getNodeGroupProfileLabel(row.type)}</>
    ),
  },
  {
    title: translate('Flavor'),
    render: ({ row }: { row: DatacenterNodeGroup }) => (
      <>{renderFieldOrDash(row.openstack_flavor?.name)}</>
    ),
  },
  {
    title: translate('Nodes'),
    render: ({ row }: { row: DatacenterNodeGroup }) => <>{row.node_count}</>,
  },
  {
    title: translate('Data disk'),
    render: ({ row }: { row: DatacenterNodeGroup }) => (
      <>{row.disk_config.data_disk_size_gb} GB</>
    ),
  },
];

/**
 * Node groups shown read-only: those of a site that repeats another site's,
 * or of a cluster that cannot be changed here.
 */
const ReadOnlyNodeGroups = ({
  nodeGroups,
  mirrorOf,
}: {
  nodeGroups: DatacenterNodeGroup[];
  mirrorOf?: string;
}) => (
  <>
    <div className="py-2 mb-2">
      <span className="font-medium text-secondary block">
        {translate('Node groups')}
      </span>
      {mirrorOf && (
        <span className="text-quaternary">
          {translate(
            'The same node groups as {datacenter}, with the flavors of this site.',
            { datacenter: mirrorOf },
          )}
        </span>
      )}
    </div>
    <SimpleTable
      columns={getNodeGroupColumns()}
      rows={nodeGroups.map((group, index) => ({ ...group, n: index + 1 }))}
      rowKey="id"
    />
  </>
);

/** Nodes of a role at the cluster's edge (load balancer, firewall), sized
 * by the offering's defaults. */
const EdgeNodesRow: React.FC<{
  count: number;
  mandatory: boolean;
  label: string;
  mandatoryLabel: string;
  description: string;
  noun: (count: number) => string;
  vcpus: number;
  ramGb: number;
  systemDiskGb: number;
  logsDiskGb: number;
  space: 0 | 4;
}> = ({
  count,
  mandatory,
  label,
  mandatoryLabel,
  description,
  noun,
  vcpus,
  ramGb,
  systemDiskGb,
  logsDiskGb,
  space,
}) =>
  count > 0 ? (
    <PropertyItem
      className="sm:gap-0"
      space={space}
      label={
        <>
          {mandatory ? mandatoryLabel : label}:
          <span className="text-quaternary font-normal block">
            {description}
          </span>
        </>
      }
      value={
        <>
          <span className="block">
            {count} {noun(count)}
          </span>
          <span className="block">
            {count * vcpus} vCPU, {count * ramGb}GB RAM
          </span>
          <span className="block">
            {count * systemDiskGb}GB system + {count * logsDiskGb}GB logs
          </span>
        </>
      }
    />
  ) : null;

export const K8sDatacenterCard: React.FC<DatacenterCardProps> = ({
  datacenter,
  index,
  topology,
  onUpdate,
  availableInfrastructures = [],
  loadingInfrastructures,
  projectUuid,
  usedVpcUuids = [],
  defaultConfigs,
  loadBalancer,
  firewall = false,
  fixedSite,
  commonFlavors,
  sharedNodeGroups,
  hideNodeGroups,
  mirrorOf,
  readOnly,
}) => {
  const handleInfrastructureChange = (infraUuid: string) => {
    const selectedInfra = availableInfrastructures.find(
      (infra) => infra.uuid === infraUuid,
    );

    onUpdate({
      ...datacenter,
      openstack_infrastructure: selectedInfra
        ? {
            uuid: selectedInfra.uuid,
            name: selectedInfra.name,
            customer_name: selectedInfra.customer_name,
          }
        : undefined,
      // Reset node groups flavors when infrastructure changes
      node_groups: datacenter.node_groups.map((group) => ({
        ...group,
        openstack_flavor: undefined,
      })),
    });
  };

  const addNodeGroup = () => {
    const newGroup: DatacenterNodeGroup = {
      id: getNewNodeGroupId(datacenter),
      type: 'worker', // Default to worker, user can change
      node_count: 3,
      disk_config: getDefaultDatacenterDiskConfig(defaultConfigs),
    };

    onUpdate({
      ...datacenter,
      node_groups: [...datacenter.node_groups, newGroup],
    });
  };

  const updateNodeGroup = (
    groupIndex: number,
    updates: Partial<DatacenterNodeGroup>,
  ) => {
    const updatedGroups = datacenter.node_groups.map((group, idx) =>
      idx === groupIndex ? { ...group, ...updates } : group,
    );

    onUpdate({
      ...datacenter,
      node_groups: updatedGroups,
    });
  };

  const removeNodeGroup = (groupIndex: number) => {
    onUpdate({
      ...datacenter,
      node_groups: datacenter.node_groups.filter(
        (_, idx) => idx !== groupIndex,
      ),
    });
  };

  const dcResources = calculateDatacenterResources(
    datacenter,
    topology,
    index,
    defaultConfigs,
    loadBalancer,
    firewall,
  );
  const controllerNodes = getControllerNodesCount(topology, index);
  const workerGroup = datacenter.node_groups?.[0];
  const loadBalancerNodes = getLoadBalancerNodesCount(
    topology,
    index,
    loadBalancer,
  );
  const loadBalancerRequired =
    getLoadBalancerMode(defaultConfigs) === 'required';
  const firewallNodes = getFirewallNodesCount(topology, index, firewall);
  const firewallRequired = getFirewallMode(defaultConfigs) === 'required';

  return (
    <AccordionCard
      title={
        <>
          {datacenter.name}
          <Badge
            variant="neutral"
            size="sm"
            shape="pill"
            tone="outline"
            className="ms-3"
          >
            {dcResources.totalNodes} nodes, {dcResources.totalVCpus} vCPUs,{' '}
            {dcResources.totalRam}GB RAM
          </Badge>
        </>
      }
      secondary
      defaultOpen
      className="mb-4 bg-secondary"
    >
      {/* The site, or the project's VPC on it; a fixed site is not picked. */}
      {!fixedSite && isCustomerVpc(defaultConfigs) && onUpdate && (
        <K8sVpcPicker
          datacenter={datacenter}
          projectUuid={projectUuid}
          usedVpcUuids={usedVpcUuids}
          onUpdate={onUpdate}
        />
      )}
      {!fixedSite && !isCustomerVpc(defaultConfigs) && (
        <FormGroup
          label={translate('Site')}
          description={translate(
            'The OpenStack site of this datacenter; the provider creates a VPC there for the cluster',
          )}
          required
          space={4}
        >
          <SelectField
            input={{
              value: datacenter?.openstack_infrastructure?.uuid || '',
              onChange: handleInfrastructureChange,
              onBlur: () => {},
            }}
            placeholder={translate('Select site...')}
            simpleValue
            isLoading={loadingInfrastructures}
            isDisabled={loadingInfrastructures}
            options={availableInfrastructures.map((infra) => ({
              value: infra.uuid,
              label: `${infra.name} (${infra.customer_name})`,
            }))}
          />
        </FormGroup>
      )}

      {/* Controller & Load Balancer Nodes Information */}
      {/* A third of the width for the term, no gap: Field's labelCol={4}.
          A fixed 200px term plus the 24px row gap wrapped the descriptions. */}
      <PropertyList variant="summary" termWidth="33.333%">
        {fixedSite && (
          <PropertyItem
            className="sm:gap-0"
            space={4}
            label={
              <>
                {translate('Site')}:
                <span className="text-quaternary font-normal block">
                  {translate('Set by the service provider')}
                </span>
              </>
            }
            value={datacenter.openstack_infrastructure?.name}
          />
        )}
        {/* Workers per site: the section above sets them, the card lists
            them with the site's other nodes. */}
        {hideNodeGroups && workerGroup && (
          <PropertyItem
            className="sm:gap-0"
            space={datacenter?.openstack_infrastructure ? 4 : 0}
            label={
              <>
                {translate('Worker nodes')}:
                <span className="text-quaternary font-normal block">
                  {translate('Run the cluster workloads')}
                </span>
              </>
            }
            value={
              <>
                <span className="block">
                  {workerGroup.node_count}{' '}
                  {workerGroup.node_count === 1
                    ? translate('worker')
                    : translate('workers')}
                  {workerGroup.openstack_flavor
                    ? `, ${workerGroup.openstack_flavor.name}`
                    : ''}
                </span>
                {workerGroup.openstack_flavor && (
                  <span className="block">
                    {workerGroup.node_count *
                      workerGroup.openstack_flavor.vcpus}{' '}
                    vCPU,{' '}
                    {Math.round(
                      (workerGroup.node_count *
                        workerGroup.openstack_flavor.ram) /
                        1024,
                    )}
                    GB RAM
                  </span>
                )}
              </>
            }
          />
        )}
        {controllerNodes > 0 && (
          <PropertyItem
            className="sm:gap-0"
            space={4}
            label={
              <>
                {translate('Controller nodes (Mandatory)')}:
                <span className="text-quaternary font-normal block">
                  {translate(
                    'Kubernetes control plane components (API server, etcd, scheduler)',
                  )}
                </span>
              </>
            }
            value={
              <>
                <span className="block">
                  {controllerNodes}{' '}
                  {controllerNodes === 1 ? 'controller' : 'controllers'}
                </span>
                <span className="block">
                  {controllerNodes *
                    (defaultConfigs?.default_controller_vcpus || 2)}{' '}
                  vCPU,{' '}
                  {controllerNodes *
                    (defaultConfigs?.default_controller_ram_gb || 4)}
                  GB RAM
                </span>
                <span className="block">
                  {controllerNodes *
                    (defaultConfigs?.default_controller_system_disk_gb || 20)}
                  GB system +{' '}
                  {controllerNodes *
                    (defaultConfigs?.default_controller_etcd_disk_gb || 50)}
                  GB etcd
                </span>
              </>
            }
          />
        )}

        <EdgeNodesRow
          count={loadBalancerNodes}
          mandatory={loadBalancerRequired}
          label={translate('Load balancer nodes')}
          mandatoryLabel={translate('Load balancer nodes (Mandatory)')}
          description={translate(
            'External load balancers for ingress and service exposure',
          )}
          noun={(n) =>
            n === 1 ? translate('load balancer') : translate('load balancers')
          }
          vcpus={defaultConfigs?.default_lb_vcpus || 2}
          ramGb={defaultConfigs?.default_lb_ram_gb || 8}
          systemDiskGb={defaultConfigs?.default_lb_system_disk_gb || 20}
          logsDiskGb={defaultConfigs?.default_lb_logs_disk_gb || 20}
          space={datacenter?.openstack_infrastructure ? 4 : 0}
        />
        <EdgeNodesRow
          count={firewallNodes}
          mandatory={firewallRequired}
          label={translate('Firewall nodes')}
          mandatoryLabel={translate('Firewall nodes (Mandatory)')}
          description={translate('Firewalls in front of the cluster')}
          noun={(n) =>
            n === 1 ? translate('firewall') : translate('firewalls')
          }
          vcpus={defaultConfigs?.default_firewall_vcpus || 2}
          ramGb={defaultConfigs?.default_firewall_ram_gb || 4}
          systemDiskGb={defaultConfigs?.default_firewall_system_disk_gb || 20}
          logsDiskGb={defaultConfigs?.default_firewall_logs_disk_gb || 20}
          space={datacenter?.openstack_infrastructure ? 4 : 0}
        />
      </PropertyList>

      {/* Node Groups Configuration */}
      {datacenter.openstack_infrastructure &&
        !hideNodeGroups &&
        (mirrorOf || readOnly ? (
          <ReadOnlyNodeGroups
            nodeGroups={datacenter.node_groups}
            mirrorOf={mirrorOf}
          />
        ) : (
          <>
            {/* Add Group Button */}
            <div className="flex items-center justify-between gap-4 py-2 mb-4">
              <div>
                <span className="font-medium text-secondary block">
                  {sharedNodeGroups
                    ? translate('Node groups (all sites)')
                    : translate('Node groups')}
                </span>
                {sharedNodeGroups && (
                  <span className="text-quaternary">
                    {translate(
                      'Defined once and deployed on every site, each with the flavor of that site.',
                    )}
                  </span>
                )}
              </div>
              <BaseButton
                variant="secondary"
                onClick={addNodeGroup}
                iconNode={<PlusCircleIcon weight="bold" />}
                label={translate('Add node group')}
                size="sm"
              />
            </div>

            {datacenter.node_groups.length === 0 && (
              <AlertItem
                type="floating"
                variant="warning"
                title={translate(
                  'Add at least one worker group to configure this datacenter',
                )}
              />
            )}

            {datacenter.node_groups.map((group, groupIndex) => (
              <K8sNodeGroupCard
                key={group.id}
                nodeGroup={group}
                index={groupIndex}
                datacenterName={datacenter.name}
                offeringUuid={datacenter.openstack_infrastructure?.uuid}
                onUpdate={(updates) => updateNodeGroup(groupIndex, updates)}
                onRemove={() => removeNodeGroup(groupIndex)}
                canRemove={datacenter.node_groups.length > 1}
                defaultConfigs={defaultConfigs}
                commonFlavors={commonFlavors}
                allSites={sharedNodeGroups}
              />
            ))}
          </>
        ))}
    </AccordionCard>
  );
};
