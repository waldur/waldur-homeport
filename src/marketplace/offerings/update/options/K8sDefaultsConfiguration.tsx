import { useQuery } from '@tanstack/react-query';
import { get } from 'es-toolkit/compat';
import React from 'react';
import { Field, FieldRenderProps, useField } from 'react-final-form';
import {
  InfrastructureModeEnum,
  LoadBalancerModeEnum,
  marketplacePublicOfferingsList,
  NodeConfigurationModeEnum,
  TopologyModeEnum,
} from 'waldur-js-client';

import { AlertItem, Switch } from 'waldur-ui';

import { MAX_PAGE_SIZE } from '@/core/api';
import { UI_STALE_TIME } from '@/core/constants';
import { required } from '@/core/validators';
import {
  BooleanGroup,
  FieldError,
  FormGroup,
  SelectField,
  StringGroup,
  NumberGroup,
  SelectGroup,
} from '@/form';
import { translate } from '@/i18n';
import {
  getAllowedTopologies,
  getDatacenterCount,
  getTopologyOptions,
  K8sClusterTopology,
  K8sDefaultConfiguration,
  validateFixedSites,
} from '@/marketplace/common/k8s-types';
import {
  K8sEgressRule,
  validateEgressRule,
} from '@/marketplace/common/k8sEgressRules';
import { K8sEgressRulesEditor } from '@/marketplace/common/K8sEgressRulesTable';
import { K8sFormSection } from '@/marketplace/common/K8sFormSection';

const getLoadBalancerModeOptions = (): Array<{
  value: LoadBalancerModeEnum;
  label: string;
}> => [
  { value: 'required', label: translate('Always included') },
  { value: 'optional', label: translate('Customer chooses') },
  { value: 'disabled', label: translate('Not offered') },
];

const getTopologyModeOptions = (): Array<{
  value: TopologyModeEnum;
  label: string;
}> => [
  { value: '1-datacenter', label: translate('Single site, 3 controllers') },
  {
    value: '3-datacenter',
    label: translate('Three sites, 1 controller each'),
  },
  { value: 'customer_choice', label: translate('Customer chooses') },
];

const getInfrastructureModeOptions = (): Array<{
  value: InfrastructureModeEnum;
  label: string;
}> => [
  {
    value: 'customer_choice',
    label: translate(
      'Customer picks the site; the VPC is created with the order',
    ),
  },
  { value: 'provider_fixed', label: translate('Provider fixes the sites') },
  {
    // Not in SDKs published before the mode existed.
    value: 'customer_vpc' as InfrastructureModeEnum,
    label: translate("Customer picks one of the project's existing VPCs"),
  },
];

type FixedSites = K8sDefaultConfiguration['fixed_openstack_offerings'];

/**
 * The OpenStack tenant offerings clusters may be deployed to: active or
 * paused ones the Kubernetes offering's organisation may use, its own or
 * shared with it, as the server requires (allowed_customer_uuid applies the
 * same rule).
 */
const useTenantOfferings = (customerUuid?: string) =>
  useQuery({
    queryKey: ['k8s-fixed-site-tenant-offerings', customerUuid],
    queryFn: () =>
      marketplacePublicOfferingsList({
        query: {
          type: ['OpenStack.Tenant'],
          state: ['Active', 'Paused'],
          allowed_customer_uuid: customerUuid,
          field: ['uuid', 'name', 'customer_name'],
          o: ['name'],
          page_size: MAX_PAGE_SIZE,
        },
      }).then((response) => response.data),
    staleTime: UI_STALE_TIME,
  });

const FixedSitesField = ({
  input,
  meta,
  topologies,
  customerUuid,
}: FieldRenderProps<FixedSites> & {
  topologies: K8sClusterTopology[];
  customerUuid?: string;
}) => {
  const { data, isLoading, error } = useTenantOfferings(customerUuid);
  const sites: FixedSites = input.value || {};
  const known = (data || []).map((offering) => ({
    value: offering.uuid,
    label: `${offering.name} (${offering.customer_name})`,
  }));
  const topologyLabels = Object.fromEntries(
    getTopologyOptions().map((option) => [option.value, option.label]),
  );

  const setSite = (topology: K8sClusterTopology, index: number, uuid) => {
    const list = Array.from(
      { length: getDatacenterCount(topology) },
      (_, i) => (i === index ? uuid : sites[topology]?.[i]) || null,
    );
    input.onChange({ ...sites, [topology]: list });
  };

  return (
    <>
      {error ? (
        <AlertItem
          type="floating"
          variant="error"
          className="mb-4"
          title={translate('Unable to load OpenStack tenant offerings.')}
        />
      ) : null}
      {topologies.map((topology) => {
        const count = getDatacenterCount(topology);
        return (
          <div key={topology} className="mb-4">
            <h6 className="text-secondary mb-2">{topologyLabels[topology]}</h6>
            {/* Full width: tenant offering names are long. */}
            <div className="grid grid-cols-1">
              {Array.from({ length: count }, (_, index) => {
                const value = sites[topology]?.[index] || null;
                // A stored site the provider no longer sees keeps its UUID.
                const options =
                  value && !known.some((option) => option.value === value)
                    ? [...known, { value, label: value }]
                    : known;
                const label =
                  count === 1
                    ? translate('Site')
                    : translate('Site {n}', { n: index + 1 });
                return (
                  <FormGroup key={index} label={label} required space={4}>
                    <SelectField
                      input={{
                        name: `${input.name}.${topology}.${index}`,
                        value,
                        onChange: (uuid) => setSite(topology, index, uuid),
                        onBlur: () => input.onBlur(),
                      }}
                      aria-label={`${topologyLabels[topology]}: ${label}`}
                      options={options}
                      placeholder={translate(
                        'Select OpenStack tenant offering...',
                      )}
                      isLoading={isLoading}
                      isClearable
                      simpleValue
                    />
                  </FormGroup>
                );
              })}
            </div>
          </div>
        );
      })}
      {meta.error ? <FieldError error={meta.error} /> : null}
    </>
  );
};

/**
 * Whether the customer or the provider picks the OpenStack infrastructure of
 * each site, and the provider's sites.
 */
const InfrastructureModeFields = ({
  name,
  customerUuid,
}: {
  name: string;
  // The organisation of the Kubernetes offering, whose tenant offerings the
  // sites must be.
  customerUuid?: string;
}) => {
  const {
    input: { value: infrastructureMode },
  } = useField<InfrastructureModeEnum>(`${name}.infrastructure_mode`, {
    subscription: { value: true },
  });
  const {
    input: { value: topologyMode },
  } = useField<TopologyModeEnum>(`${name}.topology_mode`, {
    subscription: { value: true },
  });
  const topologies = getAllowedTopologies({
    topology_mode: topologyMode || undefined,
  });
  return (
    <>
      <SelectGroup
        space={4}
        name={`${name}.infrastructure_mode`}
        label={translate('Site infrastructure')}
        description={translate(
          'Who picks the OpenStack tenant offering each site is deployed to. When not set, the customer picks.',
        )}
        options={getInfrastructureModeOptions()}
        placeholder={translate('Customer picks')}
        // Clearing hands the choice to the customer.
        isClearable
        parse={(value) => value || undefined}
        simpleValue
      />
      {infrastructureMode === 'provider_fixed' && (
        <>
          <p className="text-quaternary mb-3">
            {translate(
              'Clusters are deployed to these sites, in this order. Customers can only pick flavors that every site has.',
            )}
          </p>
          <Field
            name={`${name}.fixed_openstack_offerings`}
            component={FixedSitesField}
            topologies={topologies}
            customerUuid={customerUuid}
            validate={(value, allValues: any) => {
              const errors = validateFixedSites(
                value,
                allValues?.[name] as K8sDefaultConfiguration,
              );
              return errors.length ? errors : undefined;
            }}
          />
        </>
      )}
    </>
  );
};

const validateBaselineRules = (rules: K8sEgressRule[] | undefined) => {
  const errors = (rules || []).flatMap((rule, index) => {
    const error = validateEgressRule(rule, true);
    return error
      ? [
          translate('Baseline rule {name}: {error}', {
            name: rule.name?.trim() || index + 1,
            error,
          }),
        ]
      : [];
  });
  return errors.length ? errors : undefined;
};

const BaselineRulesField = ({ input, meta }) => (
  <>
    <K8sEgressRulesEditor
      rules={input.value || []}
      onChange={input.onChange}
      allowDomains
      emptyMessage={translate(
        'Destinations every restricted cluster needs, such as DNS, NTP, image registries and OS mirrors.',
      )}
    />
    {meta.error && (
      <div className="mt-2">
        <FieldError error={meta.error} />
      </div>
    )}
  </>
);

const FIREWALL_SIZES = [
  {
    key: 'default_firewall_vcpus',
    label: () => translate('vCPUs per Firewall'),
    help: () => translate('Number of vCPUs allocated to each firewall node'),
    max: 32,
  },
  {
    key: 'default_firewall_ram_gb',
    label: () => translate('RAM per Firewall (GB)'),
    help: () =>
      translate('Amount of RAM in GB allocated to each firewall node'),
    max: 256,
  },
  {
    key: 'default_firewall_system_disk_gb',
    label: () => translate('System Disk per Firewall (GB)'),
    help: () => translate('Size of system disk in GB for each firewall node'),
    max: 500,
  },
  {
    key: 'default_firewall_logs_disk_gb',
    label: () => translate('Logs Disk per Firewall (GB)'),
    help: () => translate('Size of logs disk in GB for each firewall node'),
    max: 2000,
  },
];

/** Firewall nodes in front of clusters, offered and sized like load
 * balancer nodes; none unless the provider offers them. */
const FirewallDefaultsSection = ({ name }: { name: string }) => {
  const {
    input: { value: firewallMode },
  } = useField<LoadBalancerModeEnum>(`${name}.firewall_mode`, {
    subscription: { value: true },
  });
  return (
    <K8sFormSection title={translate('Firewall Defaults')} topSeparator>
      <SelectGroup
        space={4}
        name={`${name}.firewall_mode`}
        label={translate('Firewall nodes')}
        description={translate(
          'Whether clusters get dedicated firewall nodes, one per site. Defaults to not offered.',
        )}
        options={getLoadBalancerModeOptions()}
        placeholder={translate('Not offered')}
        isClearable={false}
        simpleValue
      />
      {firewallMode && firewallMode !== 'disabled' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
          {FIREWALL_SIZES.map((size) => (
            <div key={size.key}>
              <NumberGroup
                space={4}
                label={size.label()}
                tooltipEnd
                help={size.help()}
                name={`${name}.${size.key}`}
                type="number"
                min="1"
                max={String(size.max)}
                parse={(value) => (value ? parseInt(value, 10) : undefined)}
              />
            </div>
          ))}
        </div>
      )}
    </K8sFormSection>
  );
};

/** A maximum may not be below the minimum it pairs with, as on the server. */
const validateNotBelow =
  (minimumPath: string) => (value: number | undefined, allValues: object) => {
    const minimum = get(allValues, minimumPath);
    return value && minimum && value < minimum
      ? translate('The maximum must not be below the minimum.')
      : undefined;
  };

const getNodeConfigurationModeOptions = (): Array<{
  value: NodeConfigurationModeEnum;
  label: string;
}> => [
  { value: 'node_groups', label: translate('Node groups') },
  { value: 'workers_per_site', label: translate('Workers per site') },
];

/** How the customer orders nodes: node groups per site, or one number of
 * workers on every site with one flavor. */
const NodeConfigurationSection = ({ name }: { name: string }) => {
  const {
    input: { value: mode },
  } = useField<NodeConfigurationModeEnum>(`${name}.node_configuration_mode`, {
    subscription: { value: true },
  });
  return (
    <K8sFormSection title={translate('Node Configuration')} topSeparator>
      <SelectGroup
        space={4}
        name={`${name}.node_configuration_mode`}
        label={translate('Node configuration')}
        description={translate(
          'Node groups let the customer define worker, storage and combined groups per site. Workers per site asks only for a number of workers on every site and one flavor, without Longhorn. Defaults to node groups.',
        )}
        options={getNodeConfigurationModeOptions()}
        placeholder={translate('Node groups')}
        isClearable={false}
        simpleValue
      />
      {mode === 'workers_per_site' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
          <div>
            <NumberGroup
              space={4}
              label={translate('Minimal workers per site')}
              tooltipEnd
              help={translate('Fewest workers on each site; 1 when empty')}
              name={`${name}.min_workers_per_site`}
              type="number"
              min="1"
              max="100"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
            />
          </div>
          <div>
            <NumberGroup
              space={4}
              label={translate('Maximal workers per site')}
              tooltipEnd
              help={translate('Most workers on each site; no limit when empty')}
              name={`${name}.max_workers_per_site`}
              type="number"
              min="1"
              max="100"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
              validate={validateNotBelow(`${name}.min_workers_per_site`)}
            />
          </div>
        </div>
      )}
    </K8sFormSection>
  );
};

/** A switch that is on unless the setting is false: it was on before
 * providers could turn it off. */
const OnUnlessFalseSwitch = ({
  name,
  label,
  description,
}: {
  name: string;
  label: string;
  description: string;
}) => {
  const { input } = useField<boolean | undefined>(name, {
    subscription: { value: true },
  });
  return (
    <div className="mb-4">
      <Switch
        checked={input.value !== false}
        onCheckedChange={(checked) => input.onChange(checked)}
        label={label}
        description={description}
      />
    </div>
  );
};

/**
 * Whether customers pick the cluster's Kubernetes version, and from which
 * versions. Off where something else decides it, such as the offering's
 * release.
 */
const KubernetesVersionSection = ({ name }: { name: string }) => {
  const {
    input: { value: enabled },
  } = useField<boolean | undefined>(`${name}.kubernetes_version_enabled`, {
    subscription: { value: true },
  });
  return (
    <K8sFormSection
      title={translate('Kubernetes Version Configuration')}
      topSeparator
    >
      <OnUnlessFalseSwitch
        name={`${name}.kubernetes_version_enabled`}
        label={translate('Customers pick the Kubernetes version')}
        description={translate(
          'Turn it off where something else decides the version, such as the release the order names. The order form then asks for no version.',
        )}
      />
      {enabled !== false && (
        <StringGroup
          space={4}
          required
          label={translate('Available Kubernetes Versions')}
          tooltipEnd
          help={translate(
            'Enter comma-separated list of Kubernetes versions (e.g., 1.32.0,1.33.0,1.34.0). This controls which versions users can select when creating clusters.',
          )}
          validate={(value) =>
            required(value) &&
            translate(
              'Users cannot create clusters until Kubernetes versions are configured.',
            )
          }
          name={`${name}.available_kubernetes_versions`}
          placeholder="1.32.0,1.33.0,1.34.0"
        />
      )}
    </K8sFormSection>
  );
};

const AccessRulesPolicySection = ({ name }: { name: string }) => (
  <K8sFormSection
    title={translate('Access rules')}
    subtitle={translate(
      'Inbound rules customers give for their clusters. Turn a kind off when your automation manages that access itself.',
    )}
    topSeparator
  >
    <OnUnlessFalseSwitch
      name={`${name}.public_access_rules_enabled`}
      label={translate('Customers may set public access rules')}
      description={translate(
        'Inbound access to the services the cluster exposes.',
      )}
    />
    <OnUnlessFalseSwitch
      name={`${name}.administrative_access_rules_enabled`}
      label={translate('Customers may set administrative access rules')}
      description={translate('Inbound SSH and Kubernetes API access.')}
    />
  </K8sFormSection>
);

/** Whether customers may restrict outbound traffic, and to what. */
const EgressPolicySection = ({ name }: { name: string }) => {
  const {
    input: { value: enabled },
  } = useField<boolean>(`${name}.egress_rules_enabled`, {
    subscription: { value: true },
  });
  return (
    <K8sFormSection
      title={translate('Egress rules')}
      subtitle={translate(
        'Let customers restrict the outbound traffic of their clusters to a list of destinations. A cluster without egress rules keeps unrestricted outbound traffic.',
      )}
      topSeparator
    >
      <BooleanGroup
        name={`${name}.egress_rules_enabled`}
        label={translate('Customers may set egress rules')}
      />
      {enabled && (
        <>
          <BooleanGroup
            name={`${name}.egress_domain_rules_allowed`}
            label={translate('Allow domain name destinations')}
            description={translate(
              'Otherwise customers can list networks (CIDR) only. Enforcing domain rules needs a DNS-aware firewall or network policy.',
            )}
          />
          <h6 className="text-secondary mt-4 mb-1">
            {translate('Baseline destinations')}
          </h6>
          <p className="text-quaternary mb-3">
            {translate(
              'Always allowed once a cluster has egress rules, and shown to customers read-only.',
            )}
          </p>
          <Field
            name={`${name}.egress_baseline_rules`}
            component={BaselineRulesField}
            validate={validateBaselineRules}
          />
        </>
      )}
    </K8sFormSection>
  );
};

export const K8sDefaultsConfiguration: React.FC<{
  offering?: { customer_uuid?: string };
}> = ({ offering }) => {
  const name = 'default_configs';
  const {
    input: { value: loadBalancerMode },
  } = useField<LoadBalancerModeEnum>(`${name}.load_balancer_mode`, {
    subscription: { value: true },
  });
  // The guide asks for versions; with the version not chosen by customers,
  // nothing in it is required.
  const {
    input: { value: versionEnabled },
  } = useField<boolean | undefined>(`${name}.kubernetes_version_enabled`, {
    subscription: { value: true },
  });
  return (
    <>
      <K8sFormSection
        title={translate('Default Kubernetes Infrastructure Sizing')}
        subtitle={translate(
          'Configure default resource allocations for controller nodes, load balancers, and storage volumes. These values will be used as defaults when users create new clusters.',
        )}
      >
        {versionEnabled !== false && (
          <AlertItem
            variant="info"
            type="floating"
            // Same 17.5px step the fields below use.
            className="mb-4"
            title={translate('Configuration Guide')}
            body={
              <>
                <p className="mb-1.5">
                  {translate(
                    'To make this Kubernetes option fully functional, you need to configure:',
                  )}
                </p>
                <ul className="mb-1.5">
                  <li>
                    <strong>{translate('Kubernetes Versions')}</strong>{' '}
                    {translate('(Required - see section below)')}
                  </li>
                  <li>
                    <strong>{translate('Default Resource Sizing')}</strong>{' '}
                    {translate('(Optional - improves user experience)')}
                  </li>
                </ul>
                <p className="mb-0">
                  {translate(
                    'Without Kubernetes versions configured, users will see a warning and cannot create clusters.',
                  )}
                </p>
              </>
            }
          />
        )}
        <SelectGroup
          space={4}
          name={`${name}.topology_mode`}
          label={translate('Cluster topology')}
          description={translate(
            'Where the controller nodes run: three in one site, or one in each of three sites. When not set, the customer chooses.',
          )}
          options={getTopologyModeOptions()}
          placeholder={translate('Customer chooses')}
          // Clearing hands the choice to the customer.
          isClearable
          parse={(value) => value || undefined}
          simpleValue
        />
        <InfrastructureModeFields
          name={name}
          customerUuid={offering?.customer_uuid}
        />
      </K8sFormSection>

      <K8sFormSection
        title={translate('Controller Node Defaults')}
        topSeparator
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
          <div>
            <NumberGroup
              space={4}
              label={translate('vCPUs per Controller')}
              tooltipEnd
              help={translate(
                'Number of vCPUs allocated to each controller node',
              )}
              name={`${name}.default_controller_vcpus`}
              type="number"
              min="1"
              max="16"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
            />
          </div>
          <div>
            <NumberGroup
              space={4}
              label={translate('RAM per Controller (GB)')}
              tooltipEnd
              help={translate(
                'Amount of RAM in GB allocated to each controller node',
              )}
              name={`${name}.default_controller_ram_gb`}
              type="number"
              min="1"
              max="64"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
          <div>
            <NumberGroup
              space={4}
              label={translate('System Disk per Controller (GB)')}
              tooltipEnd
              help={translate(
                'Size of system disk in GB for each controller node',
              )}
              name={`${name}.default_controller_system_disk_gb`}
              type="number"
              min="1"
              max="500"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
            />
          </div>
          <div>
            <NumberGroup
              space={4}
              label={translate('Data Disk per Controller (GB)')}
              tooltipEnd
              help={translate(
                'Size of data disk in GB for each controller node',
              )}
              name={`${name}.default_controller_etcd_disk_gb`}
              type="number"
              min="1"
              max="1000"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
            />
          </div>
        </div>
      </K8sFormSection>

      <K8sFormSection title={translate('Load Balancer Defaults')} topSeparator>
        <SelectGroup
          space={4}
          name={`${name}.load_balancer_mode`}
          label={translate('Load balancer nodes')}
          description={translate(
            'Whether clusters get dedicated load balancer nodes. Defaults to always included.',
          )}
          options={getLoadBalancerModeOptions()}
          placeholder={translate('Always included')}
          isClearable={false}
          simpleValue
        />
        {loadBalancerMode !== 'disabled' && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
              <div>
                <NumberGroup
                  space={4}
                  label={translate('vCPUs per Load Balancer')}
                  tooltipEnd
                  help={translate(
                    'Number of vCPUs allocated to each load balancer node',
                  )}
                  name={`${name}.default_lb_vcpus`}
                  type="number"
                  min="1"
                  max="32"
                  parse={(value) => (value ? parseInt(value, 10) : undefined)}
                />
              </div>
              <div>
                <NumberGroup
                  space={4}
                  label={translate('RAM per Load Balancer (GB)')}
                  tooltipEnd
                  help={translate(
                    'Amount of RAM in GB allocated to each load balancer node',
                  )}
                  name={`${name}.default_lb_ram_gb`}
                  type="number"
                  min="1"
                  max="256"
                  parse={(value) => (value ? parseInt(value, 10) : undefined)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
              <div>
                <NumberGroup
                  space={4}
                  label={translate('System Disk per Load Balancer (GB)')}
                  tooltipEnd
                  help={translate(
                    'Size of system disk in GB for each load balancer node',
                  )}
                  name={`${name}.default_lb_system_disk_gb`}
                  type="number"
                  min="1"
                  max="500"
                  parse={(value) => (value ? parseInt(value, 10) : undefined)}
                />
              </div>
              <div>
                <NumberGroup
                  space={4}
                  label={translate('Data Disk per Load Balancer (GB)')}
                  tooltipEnd
                  help={translate(
                    'Size of data disk in GB for each load balancer node',
                  )}
                  name={`${name}.default_lb_logs_disk_gb`}
                  type="number"
                  min="1"
                  max="2000"
                  parse={(value) => (value ? parseInt(value, 10) : undefined)}
                />
              </div>
            </div>
          </>
        )}
      </K8sFormSection>

      <FirewallDefaultsSection name={name} />
      <NodeConfigurationSection name={name} />

      <K8sFormSection
        title={translate('Worker Node Requirements')}
        topSeparator
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
          <div>
            <NumberGroup
              space={4}
              label={translate('Minimal vCPUs per Worker')}
              tooltipEnd
              help={translate(
                'Minimum number of vCPUs required for worker nodes when selecting flavors',
              )}
              name={`${name}.minimal_worker_vcpus`}
              type="number"
              min="1"
              max="32"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
            />
          </div>
          <div>
            <NumberGroup
              space={4}
              label={translate('Minimal RAM per Worker (GB)')}
              tooltipEnd
              help={translate(
                'Minimum amount of RAM in GB required for worker nodes when selecting flavors',
              )}
              name={`${name}.minimal_worker_ram_gb`}
              type="number"
              min="1"
              max="64"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
            />
          </div>
          <div>
            <NumberGroup
              space={4}
              label={translate('Maximal vCPUs per Worker')}
              tooltipEnd
              help={translate(
                'Largest number of vCPUs a worker flavor may have; no limit when empty',
              )}
              name={`${name}.maximal_worker_vcpus`}
              type="number"
              min="1"
              max="512"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
              validate={validateNotBelow(`${name}.minimal_worker_vcpus`)}
            />
          </div>
          <div>
            <NumberGroup
              space={4}
              label={translate('Maximal RAM per Worker (GB)')}
              tooltipEnd
              help={translate(
                'Largest amount of RAM in GB a worker flavor may have; no limit when empty',
              )}
              name={`${name}.maximal_worker_ram_gb`}
              type="number"
              min="1"
              max="4096"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
              validate={validateNotBelow(`${name}.minimal_worker_ram_gb`)}
            />
          </div>
        </div>
      </K8sFormSection>

      <K8sFormSection title={translate('Default Volume Sizes')} topSeparator>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-x-5">
          <div>
            <NumberGroup
              space={4}
              label={translate('Worker Data Disk (GB)')}
              tooltipEnd
              help={translate('Default size of data disk for worker nodes')}
              name={`${name}.default_worker_data_disk_gb`}
              type="number"
              min="1"
              max="10000"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
            />
          </div>
          <div>
            <NumberGroup
              space={4}
              label={translate('Storage Data Disk (GB)')}
              tooltipEnd
              help={translate('Default size of data disk for storage nodes')}
              name={`${name}.default_storage_data_disk_gb`}
              type="number"
              min="1"
              max="10000"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
            />
          </div>
          <div>
            <NumberGroup
              space={4}
              label={translate('Storage SAN Disk (GB)')}
              tooltipEnd
              help={translate(
                'Default size of virtual SAN disk for storage nodes',
              )}
              name={`${name}.default_storage_san_disk_gb`}
              type="number"
              min="1"
              max="50000"
              parse={(value) => (value ? parseInt(value, 10) : undefined)}
            />
          </div>
        </div>
      </K8sFormSection>

      <KubernetesVersionSection name={name} />

      <AccessRulesPolicySection name={name} />
      <EgressPolicySection name={name} />
    </>
  );
};
