/**
 * Kubernetes Cluster Configuration Types
 *
 * Supports the correct logical flow:
 * 1. Kubernetes Version
 * 2. Topology Selection (1 or 3 datacenters)
 * 3. Per-Datacenter OpenStack Infrastructure
 * 4. Per-Datacenter Worker/Storage Groups with flavor selection
 */

import { isEqual } from 'es-toolkit';
import type {
  InfrastructureModeEnum,
  K8sCommonFlavor,
  K8sSite,
  LoadBalancerModeEnum,
  NodeConfigurationModeEnum,
  OptionDefaultConfigs,
  TopologyModeEnum,
  K8sSitesTopologyEnum,
} from 'waldur-js-client';

import { translate } from '@/i18n';

import { K8sEgressRule } from './k8sEgressRules';

/**
 * The default_configs of a Kubernetes option. The SDK has one type for the
 * policy of every option type; the Kubernetes forms read its cluster keys.
 */
export type K8sDefaultConfiguration = OptionDefaultConfigs;

export interface LocalOpenStackFlavor {
  uuid: string;
  name: string;
  vcpus: number;
  ram: number; // in MB
  disk: number; // in GB
}

interface DatacenterDiskConfiguration {
  system_disk_size_gb: number; // Pre-configured, read-only for display
  data_disk_size_gb: number; // User-configurable
  virtual_san_disk_size_gb?: number; // Only for storage groups
}

/**
 * A node group's profile. A combined group runs application workloads and
 * serves Longhorn storage on the same nodes.
 */
export type K8sNodeGroupType = 'worker' | 'storage' | 'combined';

/** Whether a group runs application pods, and so meets the worker minimums. */
export const runsWorkloads = (type: K8sNodeGroupType | undefined) =>
  type === 'worker' || type === 'combined';

/** Whether a group serves Longhorn storage, and so carries a virtual SAN disk. */
export const servesStorage = (type: K8sNodeGroupType | undefined) =>
  type === 'storage' || type === 'combined';

export const getNodeGroupProfileLabel = (type: K8sNodeGroupType) =>
  ({
    worker: translate('Dedicated worker'),
    storage: translate('Dedicated storage'),
    combined: translate('Combined worker + storage'),
  })[type] ?? type;

export interface DatacenterNodeGroup {
  id: string;
  type: K8sNodeGroupType;
  node_count: number;
  openstack_flavor?: LocalOpenStackFlavor;
  disk_config: DatacenterDiskConfiguration;
}

export interface DatacenterConfiguration {
  id: string;
  name: string; // e.g., "Datacenter 1", "Datacenter 2", "Datacenter 3"
  openstack_infrastructure?: {
    uuid: string;
    name: string;
    // Absent on a site the provider fixed: the customer did not pick it.
    customer_name?: string;
  };
  node_groups: DatacenterNodeGroup[];
  // A cluster in the project's existing VPCs (infrastructure_mode
  // customer_vpc): the VPC of this site, and optionally its network and
  // subnet. The server fills in the names and the VPC's own offerings.
  vpc?: { uuid: string; name: string; backend_id?: string };
  network?: { uuid: string; name: string };
  subnet?: { uuid: string; name: string; cidr?: string };
  instance_offering?: { uuid: string; name: string } | null;
  volume_offering?: { uuid: string; name: string } | null;
}

export type K8sClusterTopology = K8sSitesTopologyEnum;

export const isK8sConfigFieldType = (fieldType: string | undefined) =>
  fieldType === 'k8s_cluster_config';

export interface MultiDatacenterK8sClusterConfig {
  kubernetes_version: string;
  topology: K8sClusterTopology;
  datacenters: DatacenterConfiguration[];
  public_access_rules?: any[]; // Security rules for public access
  administrative_access_rules?: any[]; // Security rules for admin access
  // Outbound destinations; any rule makes outbound traffic deny by default.
  egress_rules?: K8sEgressRule[];
  install_longhorn?: boolean; // Optional Longhorn distributed storage installation
  // Whether the cluster gets load balancer nodes. Absent in orders placed
  // before the provider could make the load balancer optional, which always
  // had one.
  load_balancer?: boolean;
  // Ordered as a number of workers on every site with one flavor, rather
  // than node groups (the offering's node_configuration_mode).
  node_configuration?: NodeConfigurationModeEnum;
  // Whether the cluster gets firewall nodes. Absent in orders placed
  // before providers could offer firewalls, which had none.
  firewall?: boolean;
}

// Default configurations - used internally
const DEFAULT_K8S_CONFIGURATION: K8sDefaultConfiguration = {
  default_controller_vcpus: 4,
  default_controller_ram_gb: 8,
  default_controller_system_disk_gb: 20,
  default_controller_etcd_disk_gb: 50,
  default_lb_vcpus: 2,
  default_lb_ram_gb: 8,
  default_lb_system_disk_gb: 20,
  default_lb_logs_disk_gb: 20,
  minimal_worker_vcpus: 2,
  minimal_worker_ram_gb: 4,
  default_worker_data_disk_gb: 100,
  default_storage_data_disk_gb: 100,
  default_storage_san_disk_gb: 500,
};

// Dynamic configuration functions

/**
 * Whether customers pick the cluster's Kubernetes version. The offering may
 * leave it to something else, such as the release the order names.
 */
export const isKubernetesVersionChosen = (
  defaultConfigs?: K8sDefaultConfiguration,
): boolean => defaultConfigs?.kubernetes_version_enabled !== false;

/**
 * Get available Kubernetes versions based on configuration
 */
export const getAvailableKubernetesVersions = (
  defaultConfigs?: K8sDefaultConfiguration,
) => {
  if (
    !defaultConfigs?.available_kubernetes_versions ||
    defaultConfigs.available_kubernetes_versions.trim() === ''
  ) {
    return [];
  }

  // Parse comma-separated versions from configuration
  const configuredVersions = defaultConfigs.available_kubernetes_versions
    .split(',')
    .map((version) => version.trim())
    .filter((version) => version.length > 0);

  // Convert to the expected format
  return configuredVersions.map((version) => ({
    value: version,
    label: `Kubernetes ${version}`,
  }));
};

/**
 * Validate configuration completeness and return warnings
 */
export const validateK8sConfiguration = (
  defaultConfigs?: K8sDefaultConfiguration,
): string[] => {
  const warnings: string[] = [];
  // No versions are needed where customers pick none.
  if (!isKubernetesVersionChosen(defaultConfigs)) {
    return warnings;
  }

  if (
    !defaultConfigs?.available_kubernetes_versions ||
    defaultConfigs.available_kubernetes_versions.trim() === ''
  ) {
    warnings.push(
      'Kubernetes versions configuration is missing. Please configure available Kubernetes versions in the offering settings.',
    );
  }

  // Validate that configured versions are valid
  if (defaultConfigs?.available_kubernetes_versions) {
    const versions = defaultConfigs.available_kubernetes_versions
      .split(',')
      .map((v) => v.trim())
      .filter((v) => v.length > 0);

    if (versions.length === 0) {
      warnings.push(
        'No valid Kubernetes versions found in configuration. Please provide comma-separated version numbers.',
      );
    }

    // Basic version format validation
    const invalidVersions = versions.filter(
      (version) => !/^\d+\.\d+\.\d+$/.test(version),
    );
    if (invalidVersions.length > 0) {
      warnings.push(
        `Invalid Kubernetes version format(s): ${invalidVersions.join(', ')}. Expected format: x.y.z`,
      );
    }
  }

  return warnings;
};

/**
 * Check if configuration is complete for form display
 */
export const isK8sConfigurationComplete = (
  defaultConfigs?: K8sDefaultConfiguration,
): boolean => {
  return validateK8sConfiguration(defaultConfigs).length === 0;
};

// Utility functions

export const getLoadBalancerMode = (
  defaultConfigs?: K8sDefaultConfiguration,
): LoadBalancerModeEnum => defaultConfigs?.load_balancer_mode || 'required';

/** The provider's topology setting; when it is not set the customer chooses. */
export const getTopologyMode = (
  defaultConfigs?: K8sDefaultConfiguration,
): TopologyModeEnum => defaultConfigs?.topology_mode || 'customer_choice';

const isClusterTopology = (value: unknown): value is K8sClusterTopology =>
  value === '1-datacenter' || value === '3-datacenter';

/**
 * The topology the form starts with. A fixed mode always wins. With
 * customer_choice the stored pick is kept, and a fresh form starts with a
 * single site.
 */
export const getInitialTopology = (
  value: Partial<MultiDatacenterK8sClusterConfig> | undefined,
  defaultConfigs?: K8sDefaultConfiguration,
): K8sClusterTopology => {
  const mode = getTopologyMode(defaultConfigs);
  if (mode !== 'customer_choice') {
    return mode;
  }
  if (isClusterTopology(value?.topology)) {
    return value.topology;
  }
  return '1-datacenter';
};

export const getTopologyOptions = (): Array<{
  value: K8sClusterTopology;
  label: string;
}> => [
  { value: '1-datacenter', label: translate('Single site, 3 controllers') },
  {
    value: '3-datacenter',
    label: translate('Three sites, 1 controller each'),
  },
];

/**
 * The offering's mode wins over the stored flag, so a flag left over from a
 * different mode cannot add or drop the load balancer.
 */
export const hasLoadBalancer = (
  config: Pick<MultiDatacenterK8sClusterConfig, 'load_balancer'>,
  defaultConfigs?: K8sDefaultConfiguration,
): boolean => {
  switch (getLoadBalancerMode(defaultConfigs)) {
    case 'disabled':
      return false;
    case 'optional':
      return config.load_balancer !== false;
    default:
      return true;
  }
};

/** The provider's firewall setting; when it is not set, none is offered. */
export const getFirewallMode = (
  defaultConfigs?: K8sDefaultConfiguration,
): LoadBalancerModeEnum => defaultConfigs?.firewall_mode || 'disabled';

/** Whether the cluster gets firewall nodes; the customer opts in. */
export const hasFirewall = (
  config: Pick<MultiDatacenterK8sClusterConfig, 'firewall'>,
  defaultConfigs?: K8sDefaultConfiguration,
): boolean => {
  switch (getFirewallMode(defaultConfigs)) {
    case 'required':
      return true;
    case 'optional':
      return config.firewall === true;
    default:
      return false;
  }
};

/**
 * The firewall key of a new cluster: present when the offering offers
 * firewalls. A stored value is left as it is; the customer's toggle sets it.
 */
const firewallKey = (
  defaultConfigs?: K8sDefaultConfiguration,
): Pick<MultiDatacenterK8sClusterConfig, 'firewall'> =>
  getFirewallMode(defaultConfigs) !== 'disabled'
    ? { firewall: hasFirewall({}, defaultConfigs) }
    : {};

export const getDefaultDatacenterDiskConfig = (
  defaultConfigs?: K8sDefaultConfiguration,
): DatacenterDiskConfiguration => ({
  system_disk_size_gb: 20, // Always pre-configured
  data_disk_size_gb: defaultConfigs?.default_worker_data_disk_gb || 100,
});

const getDefaultStorageDiskConfig = (
  defaultConfigs?: K8sDefaultConfiguration,
): DatacenterDiskConfiguration => ({
  system_disk_size_gb: 20, // Always pre-configured
  data_disk_size_gb: defaultConfigs?.default_storage_data_disk_gb || 100,
  virtual_san_disk_size_gb: defaultConfigs?.default_storage_san_disk_gb || 500,
});

/**
 * A combined group holds application data like a worker and serves Longhorn
 * like a storage node: the worker's data disk and the storage SAN disk.
 */
const getDefaultCombinedDiskConfig = (
  defaultConfigs?: K8sDefaultConfiguration,
): DatacenterDiskConfiguration => ({
  ...getDefaultDatacenterDiskConfig(defaultConfigs),
  virtual_san_disk_size_gb:
    getDefaultStorageDiskConfig(defaultConfigs).virtual_san_disk_size_gb,
});

export const getDefaultNodeGroupDiskConfig = (
  type: K8sNodeGroupType,
  defaultConfigs?: K8sDefaultConfiguration,
): DatacenterDiskConfiguration =>
  type === 'combined'
    ? getDefaultCombinedDiskConfig(defaultConfigs)
    : type === 'storage'
      ? getDefaultStorageDiskConfig(defaultConfigs)
      : getDefaultDatacenterDiskConfig(defaultConfigs);

export const getDatacenterCount = (topology: K8sClusterTopology): number =>
  topology === '1-datacenter' ? 1 : 3;

export const createDefaultClusterConfig = (
  topology: K8sClusterTopology,
  defaultConfigs?: K8sDefaultConfiguration,
): MultiDatacenterK8sClusterConfig => {
  const workersPerSite = isWorkersPerSite(defaultConfigs);
  const datacenters = Array.from(
    { length: getDatacenterCount(topology) },
    (_, i) => ({
      id: `datacenter-${i + 1}`,
      name: `Datacenter ${i + 1}`,
      node_groups: [
        {
          id: `dc${i + 1}-worker-1`,
          type: 'worker' as const,
          node_count: workersPerSite
            ? getWorkersPerSiteBounds(defaultConfigs).minimum
            : 3,
          disk_config: getDefaultDatacenterDiskConfig(defaultConfigs),
        },
      ],
    }),
  );

  // Preselect the first version the offering actually advertises. A hardcoded
  // default would leave the select showing its placeholder (the value is not
  // among its options) while the form silently holds a version the offering
  // does not support. An empty string keeps the field unset, so the required
  // check in validateMultiDatacenterConfiguration reports it.
  // None where the offering decides the version.
  const [defaultVersion] = isKubernetesVersionChosen(defaultConfigs)
    ? getAvailableKubernetesVersions(defaultConfigs)
    : [];

  return {
    kubernetes_version: defaultVersion?.value ?? '',
    topology,
    datacenters,
    load_balancer: getLoadBalancerMode(defaultConfigs) !== 'disabled',
    ...(workersPerSite
      ? {
          node_configuration: 'workers_per_site' as const,
          install_longhorn: false,
        }
      : {}),
    ...firewallKey(defaultConfigs),
  };
};

/**
 * Rebuild the sites for another topology. Cluster-wide choices (version,
 * access rules, Longhorn, load balancer) are kept; per-site infrastructure and
 * node groups start over, because they cannot be mapped between one site and
 * three.
 */
export const changeClusterTopology = (
  config: MultiDatacenterK8sClusterConfig,
  topology: K8sClusterTopology,
  defaultConfigs?: K8sDefaultConfiguration,
): MultiDatacenterK8sClusterConfig => ({
  ...config,
  topology,
  datacenters: createDefaultClusterConfig(topology, defaultConfigs).datacenters,
});

const inferTopology = (
  datacenters: unknown[],
  fallback: K8sClusterTopology,
): K8sClusterTopology => {
  if (datacenters.length === 1) {
    return '1-datacenter';
  }
  if (datacenters.length === 3) {
    return '3-datacenter';
  }
  return fallback;
};

/** The kinds of inbound rules a provider can turn off, by order-value key. */
export type K8sAccessRuleKind =
  'public_access_rules' | 'administrative_access_rules';

/** A kind of access rules is on unless the offering turned it off. */
export const isAccessRuleKindEnabled = (
  defaultConfigs: K8sDefaultConfiguration | undefined,
  kind: K8sAccessRuleKind,
): boolean => defaultConfigs?.[`${kind}_enabled`] !== false;

/**
 * Initial form value: the stored config (or a fresh one) with the load
 * balancer flag settled against the offering's mode, so the submitted order
 * always states whether a load balancer is wanted.
 *
 * A stored config keeps its own sites and topology even when the offering's
 * topology setting has changed since: rebuilding it would silently replace a
 * resource's real cluster with empty default sites. The form warns about the
 * mismatch instead (see isTopologyAllowed).
 */
/**
 * A stored firewall the offering no longer offers: turned off, as the form
 * has no checkbox for it and the server refuses it. Otherwise the stored key
 * is left as it is.
 */
const withoutRefusedFirewall = (
  value: Pick<MultiDatacenterK8sClusterConfig, 'firewall'>,
  defaultConfigs?: K8sDefaultConfiguration,
): Pick<MultiDatacenterK8sClusterConfig, 'firewall'> =>
  value.firewall === true && getFirewallMode(defaultConfigs) === 'disabled'
    ? { firewall: false }
    : {};

export const getInitialClusterConfig = (
  topology: K8sClusterTopology,
  value: MultiDatacenterK8sClusterConfig | undefined,
  defaultConfigs?: K8sDefaultConfiguration,
): MultiDatacenterK8sClusterConfig => {
  if (!value || typeof value !== 'object') {
    return createDefaultClusterConfig(topology, defaultConfigs);
  }
  if (!Array.isArray(value.datacenters)) {
    // Nothing stored describes any sites, so there is nothing to lose.
    const fresh = createDefaultClusterConfig(topology, defaultConfigs);
    return {
      ...fresh,
      ...value,
      topology,
      datacenters: fresh.datacenters,
      load_balancer: hasLoadBalancer(value, defaultConfigs),
      // New sites are made as the offering asks: workers per site take no
      // Longhorn, whatever the partial value said.
      ...(fresh.node_configuration
        ? {
            node_configuration: fresh.node_configuration,
            install_longhorn: false,
          }
        : {}),
      ...withoutRefusedFirewall(value, defaultConfigs),
    };
  }
  return {
    ...value,
    // Configs saved before the topology was recorded lack the key.
    topology: isClusterTopology(value.topology)
      ? value.topology
      : inferTopology(value.datacenters, topology),
    load_balancer: hasLoadBalancer(value, defaultConfigs),
    ...withoutRefusedFirewall(value, defaultConfigs),
  };
};

/**
 * Whether the offering's current topology setting allows this config.
 */
export const isTopologyAllowed = (
  config: Pick<MultiDatacenterK8sClusterConfig, 'topology' | 'datacenters'>,
  defaultConfigs?: K8sDefaultConfiguration,
): boolean => {
  const mode = getTopologyMode(defaultConfigs);
  if (mode !== 'customer_choice' && config.topology !== mode) {
    return false;
  }
  return (
    isClusterTopology(config.topology) &&
    config.datacenters.length === getDatacenterCount(config.topology)
  );
};

/**
 * The flavors every fixed site has, and a key naming where they come from
 * (offering, option, topology), so cached flavor lists are not mixed up.
 */
export interface CommonFlavorSource {
  key: string;
  flavors: K8sCommonFlavor[];
}

/** How the customer orders nodes; node groups unless the provider says. */
const getNodeConfigurationMode = (
  defaultConfigs?: K8sDefaultConfiguration,
): NodeConfigurationModeEnum =>
  defaultConfigs?.node_configuration_mode || 'node_groups';

export const isWorkersPerSite = (defaultConfigs?: K8sDefaultConfiguration) =>
  getNodeConfigurationMode(defaultConfigs) === 'workers_per_site';

/** The workers per site the offering allows: at least one. */
export const getWorkersPerSiteBounds = (
  defaultConfigs?: K8sDefaultConfiguration,
): { minimum: number; maximum?: number } => ({
  minimum: defaultConfigs?.min_workers_per_site || 1,
  maximum: defaultConfigs?.max_workers_per_site || undefined,
});

/** A cluster's workers per site and their flavor's name, from its first
 * site's worker group. */
export const getWorkersPerSite = (
  config: Pick<MultiDatacenterK8sClusterConfig, 'datacenters'>,
): { count?: number; flavorName?: string } => {
  // A site picked again loses its flavor: take the name from any site.
  const groups = (config.datacenters || []).map(
    (datacenter) => datacenter.node_groups?.[0],
  );
  return {
    count: groups[0]?.node_count,
    flavorName: groups.find((group) => group?.openstack_flavor?.name)
      ?.openstack_flavor.name,
  };
};

/**
 * The node configuration a stored cluster must be switched to, when it was
 * ordered in another than the offering asks for now; it is not switched
 * unasked, as that would change what the customer ordered.
 */
export const getNodeConfigurationMismatch = (
  config: Pick<MultiDatacenterK8sClusterConfig, 'node_configuration'>,
  defaultConfigs?: K8sDefaultConfiguration,
): NodeConfigurationModeEnum | undefined =>
  (config.node_configuration === 'workers_per_site') ===
  isWorkersPerSite(defaultConfigs)
    ? undefined
    : getNodeConfigurationMode(defaultConfigs);

/**
 * A cluster switched to the offering's node configuration. To workers per
 * site: one worker group per site, its count from the first group within the
 * bounds, no flavor yet and no Longhorn. To node groups: the groups as they
 * are, without the marker.
 */
export const switchNodeConfiguration = (
  config: MultiDatacenterK8sClusterConfig,
  defaultConfigs?: K8sDefaultConfiguration,
): MultiDatacenterK8sClusterConfig => {
  if (!isWorkersPerSite(defaultConfigs)) {
    const { node_configuration: _marker, ...rest } = config;
    return rest;
  }
  const { minimum, maximum } = getWorkersPerSiteBounds(defaultConfigs);
  const count = Math.min(
    Math.max(getWorkersPerSite(config).count || minimum, minimum),
    maximum || Infinity,
  );
  return {
    ...config,
    node_configuration: 'workers_per_site',
    install_longhorn: false,
    datacenters: buildWorkersPerSiteNodeGroups(
      config.datacenters,
      count,
      [],
      undefined,
      defaultConfigs,
    ),
  };
};

/**
 * Every site's one worker group: the same count, and that site's own flavor
 * of the picked name (left unset where the site lacks it).
 */
export const buildWorkersPerSiteNodeGroups = (
  datacenters: DatacenterConfiguration[],
  count: number,
  flavors: K8sCommonFlavor[],
  flavorName: string | undefined,
  defaultConfigs?: K8sDefaultConfiguration,
): DatacenterConfiguration[] =>
  datacenters.map((datacenter, index) => ({
    ...datacenter,
    node_groups: [
      {
        id: `dc${index + 1}-worker-1`,
        type: 'worker',
        node_count: count,
        // While the sites' flavors are not known, a site keeps its own
        // flavor of the name.
        openstack_flavor:
          getSiteFlavor(flavors, flavorName, index) ??
          (datacenter.node_groups?.[0]?.openstack_flavor?.name === flavorName
            ? datacenter.node_groups[0].openstack_flavor
            : undefined),
        disk_config:
          datacenter.node_groups?.[0]?.disk_config ??
          getDefaultDatacenterDiskConfig(defaultConfigs),
      },
    ],
  }));

/**
 * The flavors every site has under one name with the same vCPUs and RAM, in
 * the shape the provider's fixed sites are served in. Mirrors
 * `common_flavors` in waldur-mastermind; a name used twice on a site is left
 * out, as it is not clear which one is meant.
 */
export const intersectSiteFlavors = (
  siteOfferingUuids: string[],
  flavorsPerSite: Array<
    Array<{
      uuid: string;
      name: string;
      cores: number;
      ram: number;
      disk: number;
    }>
  >,
): K8sCommonFlavor[] => {
  if (!flavorsPerSite.length) {
    return [];
  }
  const byNamePerSite = flavorsPerSite.map((flavors) => {
    const byName = new Map<string, (typeof flavors)[number]>();
    const repeated = new Set<string>();
    flavors.forEach((flavor) => {
      if (byName.has(flavor.name)) {
        repeated.add(flavor.name);
      }
      byName.set(flavor.name, flavor);
    });
    repeated.forEach((name) => byName.delete(name));
    return byName;
  });
  const [first, ...others] = byNamePerSite;
  return [...first.values()]
    .filter((flavor) =>
      others.every((byName) => {
        const other = byName.get(flavor.name);
        return (
          other && other.cores === flavor.cores && other.ram === flavor.ram
        );
      }),
    )
    .map((flavor) => ({
      name: flavor.name,
      cores: flavor.cores,
      ram: flavor.ram,
      disk: Math.min(
        ...byNamePerSite.map((byName) => byName.get(flavor.name).disk),
      ),
      sites: byNamePerSite.map((byName, index) => ({
        offering_uuid: siteOfferingUuids[index],
        flavor_uuid: byName.get(flavor.name).uuid,
      })),
    }))
    .sort((a, b) => a.cores - b.cores || a.ram - b.ram);
};

/** Who picks the OpenStack infrastructure of each site; unset, the customer. */
export const getInfrastructureMode = (
  defaultConfigs?: K8sDefaultConfiguration,
): InfrastructureModeEnum =>
  defaultConfigs?.infrastructure_mode || 'customer_choice';

export const isProviderFixed = (defaultConfigs?: K8sDefaultConfiguration) =>
  getInfrastructureMode(defaultConfigs) === 'provider_fixed';

/**
 * The customer picks an existing VPC of the project for each site. Compared
 * as a string: SDKs published before the mode existed do not list it.
 */
const CUSTOMER_VPC_MODE = 'customer_vpc';

export const isCustomerVpc = (defaultConfigs?: K8sDefaultConfiguration) =>
  (getInfrastructureMode(defaultConfigs) as string) === CUSTOMER_VPC_MODE;

/** The topologies the offering's topology_mode lets a cluster have. */
export const getAllowedTopologies = (
  defaultConfigs?: K8sDefaultConfiguration,
): K8sClusterTopology[] => {
  const mode = getTopologyMode(defaultConfigs);
  return mode === 'customer_choice' ? ['1-datacenter', '3-datacenter'] : [mode];
};

type FixedSites = K8sDefaultConfiguration['fixed_openstack_offerings'];

/**
 * The provider's site lists, checked as the server checks them when the
 * option is saved: every allowed topology needs its number of distinct sites.
 */
export const validateFixedSites = (
  sites: FixedSites | '' | undefined,
  defaultConfigs?: K8sDefaultConfiguration,
): string[] =>
  getAllowedTopologies(defaultConfigs).flatMap((topology) => {
    const picked = ((sites || {})[topology] || []).filter(Boolean);
    const count = getDatacenterCount(topology);
    if (picked.length !== count) {
      return [
        count === 1
          ? translate('Pick the site of the single-site layout.')
          : translate('Pick all three sites of the three-site layout.'),
      ];
    }
    if (new Set(picked).size !== count) {
      return [
        translate('The three sites of the three-site layout must differ.'),
      ];
    }
    return [];
  });

/**
 * The option's settings as they are saved: the site lists only with
 * provider_fixed, and only for the topologies the option allows, so lists
 * left behind by another setting are not kept unseen.
 */
export const cleanFixedSitesPolicy = <T extends K8sDefaultConfiguration>(
  defaultConfigs: T,
): T => {
  const { fixed_openstack_offerings: sites, ...rest } = defaultConfigs;
  if (!isProviderFixed(defaultConfigs) || !sites) {
    return rest as T;
  }
  return {
    ...rest,
    fixed_openstack_offerings: Object.fromEntries(
      getAllowedTopologies(defaultConfigs)
        .filter((topology) => sites[topology])
        .map((topology) => [topology, sites[topology].filter(Boolean)]),
    ),
  } as T;
};

/** Where a flavor stands against the offering's worker requirements. */
const getWorkerLimitStatus = (
  cores: number,
  ramMb: number,
  defaultConfigs?: K8sDefaultConfiguration,
): 'fits' | 'below' | 'above' => {
  const minimalVcpus = defaultConfigs?.minimal_worker_vcpus;
  const minimalRamGb = defaultConfigs?.minimal_worker_ram_gb;
  const maximalVcpus = defaultConfigs?.maximal_worker_vcpus;
  const maximalRamGb = defaultConfigs?.maximal_worker_ram_gb;
  if (
    (minimalVcpus && cores < minimalVcpus) ||
    (minimalRamGb && ramMb < minimalRamGb * 1024)
  ) {
    return 'below';
  }
  if (
    (maximalVcpus && cores > maximalVcpus) ||
    (maximalRamGb && ramMb > maximalRamGb * 1024)
  ) {
    return 'above';
  }
  return 'fits';
};

/**
 * Whether a flavor may run worker nodes: within the offering's worker
 * requirements, its minimums and maximums.
 */
export const fitsWorkerLimits = (
  flavor: Pick<LocalOpenStackFlavor, 'vcpus' | 'ram'>,
  defaultConfigs?: K8sDefaultConfiguration,
) => getWorkerLimitStatus(flavor.vcpus, flavor.ram, defaultConfigs) === 'fits';

const formatRange = (
  minimum: number | undefined,
  maximum: number | undefined,
  unit: string,
) => {
  if (minimum && maximum) {
    return `${minimum}–${maximum} ${unit}`;
  }
  if (minimum) {
    return `${minimum}+ ${unit}`;
  }
  return maximum
    ? translate('at most {amount}', { amount: `${maximum} ${unit}` })
    : null;
};

/** The offering's worker requirements as text, or null when it sets none. */
export const formatWorkerRequirements = (
  defaultConfigs?: K8sDefaultConfiguration,
): string | null => {
  const parts = [
    formatRange(
      defaultConfigs?.minimal_worker_vcpus,
      defaultConfigs?.maximal_worker_vcpus,
      'vCPUs',
    ),
    formatRange(
      defaultConfigs?.minimal_worker_ram_gb,
      defaultConfigs?.maximal_worker_ram_gb,
      'GB RAM',
    ),
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
};

/**
 * Common flavors a node group may use: worker groups only those meeting the
 * offering's worker minimums, as the server checks them.
 */
export const filterCommonFlavors = (
  flavors: K8sCommonFlavor[],
  nodeGroupType: DatacenterNodeGroup['type'],
  defaultConfigs?: K8sDefaultConfiguration,
): K8sCommonFlavor[] =>
  runsWorkloads(nodeGroupType)
    ? flavors.filter(
        (flavor) =>
          getWorkerLimitStatus(flavor.cores, flavor.ram, defaultConfigs) ===
          'fits',
      )
    : flavors;

export const normalizeUuid = (uuid: string | undefined) =>
  (uuid || '').replace(/-/g, '').toLowerCase();

/**
 * How a cluster's sites relate to the provider's current ones: none set yet
 * (a fresh order or a topology switch), the same sites in the same order, or
 * others, such as a resource's sites before the provider changed them.
 */
export const getFixedSitesState = (
  datacenters: DatacenterConfiguration[],
  sites: K8sSite[],
): 'empty' | 'match' | 'mismatch' => {
  if (datacenters.every((datacenter) => !datacenter.openstack_infrastructure)) {
    return 'empty';
  }
  const same =
    datacenters.length === sites.length &&
    datacenters.every(
      (datacenter, index) =>
        normalizeUuid(datacenter.openstack_infrastructure?.uuid) ===
        normalizeUuid(sites[index].uuid),
    );
  return same ? 'match' : 'mismatch';
};

/** A node group id the datacenter does not use yet. */
export const getNewNodeGroupId = (datacenter: DatacenterConfiguration) => {
  const taken = new Set(datacenter.node_groups.map((group) => group.id));
  let n = datacenter.node_groups.length + 1;
  while (taken.has(`${datacenter.id}-group-${n}`)) {
    n += 1;
  }
  return `${datacenter.id}-group-${n}`;
};

/**
 * Whether switching the topology would discard anything the customer chose
 * for the sites: an infrastructure they picked, or node groups other than the
 * defaults. Sites the provider fixed are not the customer's choice.
 */
export const hasSiteChoices = (
  config: MultiDatacenterK8sClusterConfig,
  defaultConfigs?: K8sDefaultConfiguration,
) => {
  const defaults = createDefaultClusterConfig(
    config.topology,
    defaultConfigs,
  ).datacenters;
  const providerFixed = isProviderFixed(defaultConfigs);
  return config.datacenters.some(
    (datacenter, index) =>
      (!providerFixed && Boolean(datacenter.openstack_infrastructure)) ||
      !isEqual(datacenter.node_groups, defaults[index]?.node_groups),
  );
};

/** A common flavor as one site's own: that site's flavor UUID. */
export const getSiteFlavor = (
  flavors: K8sCommonFlavor[],
  name: string | undefined,
  siteIndex: number,
): LocalOpenStackFlavor | undefined => {
  const flavor = name && flavors.find((item) => item.name === name);
  const site = flavor && flavor.sites[siteIndex];
  if (!site) {
    return undefined;
  }
  return {
    uuid: site.flavor_uuid,
    name: flavor.name,
    vcpus: flavor.cores,
    ram: flavor.ram,
    disk: flavor.disk,
  };
};

// The first site's group ids, renamed for another site: dc1-worker-1 is
// dc2-worker-1 on the second.
const getMirroredGroupId = (id: string, siteIndex: number) => {
  if (siteIndex === 0) {
    return id;
  }
  const n = siteIndex + 1;
  if (id.startsWith('dc1-')) {
    return `dc${n}-${id.slice('dc1-'.length)}`;
  }
  if (id.startsWith('datacenter-1-')) {
    return `datacenter-${n}-${id.slice('datacenter-1-'.length)}`;
  }
  return `dc${n}-${id}`;
};

/**
 * The datacenters of a cluster on the sites the provider fixed: one per site,
 * in order, each with the same node groups, and each group's flavor that
 * site's own flavor of the same name. A flavor the sites do not share is
 * dropped, so the customer picks it again.
 */
export const mirrorFixedSiteDatacenters = (
  sites: K8sSite[],
  flavors: K8sCommonFlavor[],
  nodeGroups: DatacenterNodeGroup[],
): DatacenterConfiguration[] =>
  sites.map((site, siteIndex) => ({
    id: `datacenter-${siteIndex + 1}`,
    name: `Datacenter ${siteIndex + 1}`,
    openstack_infrastructure: { uuid: site.uuid, name: site.name },
    node_groups: nodeGroups.map((group) => {
      const { openstack_flavor: _flavor, ...rest } = group;
      const flavor = getSiteFlavor(
        flavors,
        group.openstack_flavor?.name,
        siteIndex,
      );
      const mirrored = {
        ...rest,
        id: getMirroredGroupId(group.id, siteIndex),
      };
      return flavor ? { ...mirrored, openstack_flavor: flavor } : mirrored;
    }),
  }));

export const getControllerNodesCount = (
  topology: K8sClusterTopology,
  datacenterIndex: number,
): number => {
  if (topology === '1-datacenter') {
    // For single datacenter: 3 controllers in the single datacenter
    return datacenterIndex === 0 ? 3 : 0;
  } else {
    // For 3-datacenter: 1 controller per datacenter
    return 1;
  }
};

/**
 * Nodes of a role at the cluster's edge (load balancer, firewall) in a
 * datacenter: one in the single datacenter, or one in each of three.
 */
const getEdgeNodesCount = (
  topology: K8sClusterTopology,
  datacenterIndex: number,
  present: boolean,
): number => {
  if (!present) {
    return 0;
  }
  return topology === '1-datacenter' ? (datacenterIndex === 0 ? 1 : 0) : 1;
};

export const getLoadBalancerNodesCount = (
  topology: K8sClusterTopology,
  datacenterIndex: number,
  loadBalancer = true,
): number => getEdgeNodesCount(topology, datacenterIndex, loadBalancer);

export const getFirewallNodesCount = (
  topology: K8sClusterTopology,
  datacenterIndex: number,
  firewall = false,
): number => getEdgeNodesCount(topology, datacenterIndex, firewall);

export const calculateDatacenterResources = (
  datacenter: DatacenterConfiguration,
  topology: K8sClusterTopology,
  datacenterIndex: number,
  defaultConfigs: K8sDefaultConfiguration = DEFAULT_K8S_CONFIGURATION,
  loadBalancer = true,
  firewall = false,
) => {
  let workerNodes = 0;
  let storageNodes = 0;
  let combinedNodes = 0;
  let totalVCpus = 0;
  let totalRam = 0; // in GB
  let totalSystemStorage = 0;
  let totalDataStorage = 0;
  let totalSanStorage = 0;

  // Calculate worker/storage nodes
  datacenter.node_groups.forEach((group) => {
    if (group.type === 'worker') {
      workerNodes += group.node_count;
    } else if (group.type === 'storage') {
      storageNodes += group.node_count;
    } else if (group.type === 'combined') {
      combinedNodes += group.node_count;
    }

    if (group.openstack_flavor) {
      totalVCpus += group.openstack_flavor.vcpus * group.node_count;
      totalRam += Math.round(
        (group.openstack_flavor.ram / 1024) * group.node_count,
      ); // Convert MB to GB
    }

    totalSystemStorage +=
      group.disk_config.system_disk_size_gb * group.node_count;
    totalDataStorage += group.disk_config.data_disk_size_gb * group.node_count;

    if (group.disk_config.virtual_san_disk_size_gb) {
      totalSanStorage +=
        group.disk_config.virtual_san_disk_size_gb * group.node_count;
    }
  });

  // Add controller and load balancer nodes
  const controllerNodes = getControllerNodesCount(topology, datacenterIndex);
  const loadBalancerNodes = getLoadBalancerNodesCount(
    topology,
    datacenterIndex,
    loadBalancer,
  );
  const firewallNodes = getFirewallNodesCount(
    topology,
    datacenterIndex,
    firewall,
  );
  const totalNodes =
    workerNodes +
    storageNodes +
    combinedNodes +
    controllerNodes +
    loadBalancerNodes +
    firewallNodes;

  // Controller nodes use configured default resources
  const controllerVCpus =
    controllerNodes * (defaultConfigs.default_controller_vcpus || 2);
  const controllerRam =
    controllerNodes * (defaultConfigs.default_controller_ram_gb || 4);
  const controllerSystemStorage =
    controllerNodes * (defaultConfigs.default_controller_system_disk_gb || 20);
  const controllerDataStorage =
    controllerNodes * (defaultConfigs.default_controller_etcd_disk_gb || 50);

  // Load balancer nodes use configured default resources
  const lbVCpus = loadBalancerNodes * (defaultConfigs.default_lb_vcpus || 2);
  const lbRam = loadBalancerNodes * (defaultConfigs.default_lb_ram_gb || 8);
  const lbSystemStorage =
    loadBalancerNodes * (defaultConfigs.default_lb_system_disk_gb || 20);
  const lbDataStorage =
    loadBalancerNodes * (defaultConfigs.default_lb_logs_disk_gb || 20);

  // Firewall nodes too
  const fwVCpus = firewallNodes * (defaultConfigs.default_firewall_vcpus || 2);
  const fwRam = firewallNodes * (defaultConfigs.default_firewall_ram_gb || 4);
  const fwSystemStorage =
    firewallNodes * (defaultConfigs.default_firewall_system_disk_gb || 20);
  const fwDataStorage =
    firewallNodes * (defaultConfigs.default_firewall_logs_disk_gb || 20);

  return {
    workerNodes,
    storageNodes,
    combinedNodes,
    controllerNodes,
    loadBalancerNodes,
    firewallNodes,
    totalNodes,
    totalVCpus: totalVCpus + controllerVCpus + lbVCpus + fwVCpus,
    totalRam: totalRam + controllerRam + lbRam + fwRam,
    totalSystemStorage:
      totalSystemStorage +
      controllerSystemStorage +
      lbSystemStorage +
      fwSystemStorage,
    totalDataStorage:
      totalDataStorage + controllerDataStorage + lbDataStorage + fwDataStorage,
    totalSanStorage,
  };
};

export const calculateTotalClusterResources = (
  config: MultiDatacenterK8sClusterConfig,
  defaultConfigs?: K8sDefaultConfiguration,
) => {
  const loadBalancer = hasLoadBalancer(config, defaultConfigs);
  const firewall = hasFirewall(config, defaultConfigs);
  return config.datacenters.reduce(
    (totals, datacenter, index) => {
      const dcResources = calculateDatacenterResources(
        datacenter,
        config.topology,
        index,
        defaultConfigs,
        loadBalancer,
        firewall,
      );
      return {
        totalNodes: totals.totalNodes + dcResources.totalNodes,
        totalWorkerNodes: totals.totalWorkerNodes + dcResources.workerNodes,
        totalStorageNodes: totals.totalStorageNodes + dcResources.storageNodes,
        totalCombinedNodes:
          totals.totalCombinedNodes + dcResources.combinedNodes,
        totalControllerNodes:
          totals.totalControllerNodes + dcResources.controllerNodes,
        totalLoadBalancerNodes:
          totals.totalLoadBalancerNodes + dcResources.loadBalancerNodes,
        totalFirewallNodes:
          totals.totalFirewallNodes + dcResources.firewallNodes,
        totalVCpus: totals.totalVCpus + dcResources.totalVCpus,
        totalRam: totals.totalRam + dcResources.totalRam,
        totalSystemStorage:
          totals.totalSystemStorage + dcResources.totalSystemStorage,
        totalDataStorage:
          totals.totalDataStorage + dcResources.totalDataStorage,
        totalSanStorage: totals.totalSanStorage + dcResources.totalSanStorage,
      };
    },
    {
      totalNodes: 0,
      totalWorkerNodes: 0,
      totalStorageNodes: 0,
      totalCombinedNodes: 0,
      totalControllerNodes: 0,
      totalLoadBalancerNodes: 0,
      totalFirewallNodes: 0,
      totalVCpus: 0,
      totalRam: 0,
      totalSystemStorage: 0,
      totalDataStorage: 0,
      totalSanStorage: 0,
    },
  );
};

const validateDatacenterConfiguration = (
  datacenter: DatacenterConfiguration,
  defaultConfigs?: K8sDefaultConfiguration,
  // Workers per site: the one worker group is the site's workers, and a
  // missing flavor is reported once for the cluster.
  workersPerSite = false,
): string[] => {
  const errors: string[] = [];
  const groupLabel = (group: DatacenterNodeGroup, index: number) =>
    workersPerSite
      ? `${datacenter.name} workers`
      : `${datacenter.name} ${group.type} group ${index + 1}`;
  const providerFixed = isProviderFixed(defaultConfigs);

  // On fixed sites the customer picks no infrastructure; a missing site is
  // reported once for the whole cluster. In the project's VPCs, the VPC
  // picked gives the site.
  if (isCustomerVpc(defaultConfigs)) {
    if (!datacenter.vpc) {
      errors.push(`${datacenter.name}: VPC must be selected`);
    }
  } else if (!providerFixed && !datacenter.openstack_infrastructure) {
    errors.push(
      `${datacenter.name}: OpenStack infrastructure must be selected`,
    );
  }

  if (datacenter.node_groups.length === 0) {
    errors.push(`${datacenter.name}: At least one node group is required`);
  }

  const hasWorkerGroup = datacenter.node_groups.some((group) =>
    runsWorkloads(group.type),
  );
  if (!hasWorkerGroup) {
    errors.push(
      `${datacenter.name}: At least one worker or combined group is required`,
    );
  }

  datacenter.node_groups.forEach((group, index) => {
    if (!group.openstack_flavor) {
      if (!workersPerSite) {
        errors.push(
          `${groupLabel(group, index)}: OpenStack flavor must be selected`,
        );
      }
    } else if (runsWorkloads(group.type)) {
      // Nodes running workloads keep to the worker requirements, as the
      // server checks them on fixed sites and in the project's VPCs.
      const status = getWorkerLimitStatus(
        group.openstack_flavor.vcpus,
        group.openstack_flavor.ram,
        defaultConfigs,
      );
      if (status !== 'fits') {
        errors.push(
          `${groupLabel(group, index)}: Flavor ${group.openstack_flavor.name} is ${status} the ${status === 'below' ? 'minimum' : 'maximum'} for worker nodes`,
        );
      }
    }

    if (group.node_count < 1) {
      errors.push(`${groupLabel(group, index)}: Node count must be at least 1`);
    }

    if (group.disk_config.data_disk_size_gb < 10) {
      errors.push(
        `${groupLabel(group, index)}: Data disk must be at least 10GB`,
      );
    }

    if (
      servesStorage(group.type) &&
      (!group.disk_config.virtual_san_disk_size_gb ||
        group.disk_config.virtual_san_disk_size_gb < 100)
    ) {
      errors.push(
        `${groupLabel(group, index)}: Virtual SAN disk must be at least 100GB`,
      );
    }
  });

  return errors;
};

export const validateMultiDatacenterConfiguration = (
  config: MultiDatacenterK8sClusterConfig,
  defaultConfigs?: K8sDefaultConfiguration,
): string[] => {
  const errors: string[] = [];

  if (!config.kubernetes_version && isKubernetesVersionChosen(defaultConfigs)) {
    errors.push('Kubernetes version must be selected');
  }

  if (!config.topology) {
    errors.push('Cluster topology must be selected');
  }

  // Checked as workers per site only when the cluster is one; one ordered
  // otherwise is reported below until switched.
  const workersPerSite =
    isWorkersPerSite(defaultConfigs) &&
    config.node_configuration === 'workers_per_site';

  const expectedDatacenters = getDatacenterCount(config.topology);
  if (config.datacenters.length !== expectedDatacenters) {
    errors.push(
      `${config.topology} requires exactly ${expectedDatacenters} datacenter(s), but ${config.datacenters.length} configured`,
    );
  }

  if (isProviderFixed(defaultConfigs)) {
    if (
      config.datacenters.some(
        (datacenter) => !datacenter.openstack_infrastructure,
      )
    ) {
      errors.push("The provider's sites of the cluster are not set");
    }
    // The other sites repeat the first one's node groups, so their errors
    // would only repeat its own.
    config.datacenters.slice(0, 1).forEach((datacenter) => {
      errors.push(
        ...validateDatacenterConfiguration(
          datacenter,
          defaultConfigs,
          workersPerSite,
        ),
      );
    });
  } else {
    config.datacenters.forEach((datacenter) => {
      errors.push(
        ...validateDatacenterConfiguration(
          datacenter,
          defaultConfigs,
          workersPerSite,
        ),
      );
    });
  }
  if (
    workersPerSite &&
    config.datacenters.some(
      (datacenter) => !datacenter.node_groups?.[0]?.openstack_flavor,
    )
  ) {
    errors.push('Worker flavor must be selected');
  }

  if (isCustomerVpc(defaultConfigs)) {
    const vpcs = config.datacenters
      .map((datacenter) => datacenter.vpc?.uuid)
      .filter(Boolean);
    if (new Set(vpcs).size < vpcs.length) {
      errors.push('Each datacenter must use a different VPC');
    }
  } else if (
    !isProviderFixed(defaultConfigs) &&
    config.node_configuration === 'workers_per_site'
  ) {
    // Workers per site run on as many sites as the cluster has datacenters.
    const sites = config.datacenters
      .map((datacenter) => datacenter.openstack_infrastructure?.uuid)
      .filter(Boolean);
    if (new Set(sites).size < sites.length) {
      errors.push('Each datacenter must use a different site');
    }
  }

  if (getNodeConfigurationMismatch(config, defaultConfigs)) {
    errors.push(
      "The cluster's node configuration differs from the offering's: switch it first",
    );
  } else if (isWorkersPerSite(defaultConfigs)) {
    const { count } = getWorkersPerSite(config);
    const { minimum, maximum } = getWorkersPerSiteBounds(defaultConfigs);
    if (!count || count < minimum || (maximum && count > maximum)) {
      errors.push(
        maximum
          ? `Workers per site must be between ${minimum} and ${maximum}`
          : `Workers per site must be at least ${minimum}`,
      );
    }
  }

  // Validate Longhorn storage requirements
  if (config.install_longhorn) {
    const totalStorageNodes = config.datacenters.reduce((total, datacenter) => {
      return (
        total +
        datacenter.node_groups
          .filter((group) => servesStorage(group.type))
          .reduce((sum, group) => sum + group.node_count, 0)
      );
    }, 0);

    if (totalStorageNodes < 3) {
      errors.push(
        'Longhorn installation requires at least 3 storage or combined nodes across all datacenters',
      );
    }

    const hasStorageGroup = config.datacenters.some((datacenter) =>
      datacenter.node_groups.some((group) => servesStorage(group.type)),
    );

    if (!hasStorageGroup) {
      errors.push(
        'Longhorn installation requires at least one storage or combined node group',
      );
    }
  }

  return errors;
};

export const validateNumberOrRange = (value) => {
  // const regex = /^\\d+(-\\d+)?$/;
  const regex = /^\d+(-\d+)?$/;

  if (!regex.test(value)) {
    return translate("Fails format validation. e.g., '80' or '80-100'");
  }

  // If format is valid, perform numeric validation
  const parts = value.split('-');
  const startNum = parseInt(parts[0]);

  if (parts.length === 2) {
    const endNum = parseInt(parts[1]);
    // Ensure the end number is not empty and the start is <= end
    if (isNaN(endNum) || startNum > endNum) {
      return translate(
        'Invalid range. Ensure the end number is greater than or equal to the start number.',
      );
    }
  }

  return undefined;
};
