import { FC } from 'react';
import { MergedPluginOptions } from 'waldur-js-client';

import { EditSchedulesButton } from '@/booking/EditSchedulesButton';
import { CheckOrX } from '@/core/CheckOrX';
import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';
import {
  BooleanEditField,
  CommaSeparatedListEditField,
  EditFieldProvider,
  NumberEditField,
  SelectEditField,
  StringEditField,
  withEditField,
} from '@/form/editFields';
import { TabbedSection } from '@/form/TabbedSection';
import { translate } from '@/i18n';
import { RemoteActions } from '@/marketplace/offerings/update/integration/RemoteActions';
import { OfferingEditPanelProps } from '@/marketplace/offerings/update/integration/types';
import { useUpdateOfferingIntegration } from '@/marketplace/offerings/update/integration/utils';

import { GpuBillingNotice } from './GpuBillingNotice';
import { OpenStackExternalIpsField } from './OpenStackExternalIpsField';

const ExternalIpsEditField = withEditField(OpenStackExternalIpsField);

// The metrics Waldur reads from Nova's server diagnostics, by catalogue key;
// the volume ones go on each attached volume's own resource.
const getInstanceMetricOptions = () => [
  { value: 'vm.cpu.utilization', label: translate('CPU utilization') },
  { value: 'vm.cpu.time', label: translate('CPU time') },
  { value: 'vm.memory.utilization', label: translate('Memory utilization') },
  { value: 'vm.network.io', label: translate('Network traffic') },
  { value: 'vm.disk.io', label: translate('Disk throughput') },
  { value: 'vm.disk.operations', label: translate('Disk I/O operations') },
  { value: 'volume.io', label: translate('Volume throughput') },
  { value: 'volume.operations', label: translate('Volume I/O operations') },
];

// Checked against the SDK, so a rename of the backend option fails the build.
const BILL_INACTIVE_INSTANCES =
  'bill_inactive_instances' satisfies keyof MergedPluginOptions;
type BillInactiveInstances =
  MergedPluginOptions[typeof BILL_INACTIVE_INSTANCES];
const BILL_FLAVOR_GPUS = 'bill_flavor_gpus' satisfies keyof MergedPluginOptions;

const BILLING_SOURCE_OPTIONS = [
  { value: 'quota', label: translate('Quota (flavor-derived)') },
  { value: 'placement', label: translate('Placement allocations') },
];

const FEDERATED_USER_FIELD_OPTIONS = [
  { value: 'username', label: translate('Username') },
  { value: 'email', label: translate('Email') },
  { value: 'civil_number', label: translate('Civil number') },
  { value: 'preferred_username', label: translate('Preferred username') },
];

const FEDERATED_USER_MATCH_OPTIONS = [
  { value: 'id', label: translate('Keystone user ID') },
  { value: 'name', label: translate('Keystone user name') },
  { value: 'federation', label: translate('Keystone federation') },
];

const renderOptionLabel = (options, defaultValue) => (val) =>
  (options.find((o) => o.value === (val || defaultValue)) || {}).label || val;

export const OpenStackProvisioningConfigSection: FC<OfferingEditPanelProps> = (
  props,
) => {
  const { update } = useUpdateOfferingIntegration(
    props.offering,
    props.refetch,
  );

  const showSnapshotLimit =
    props.offering.plugin_options?.storage_mode == 'dynamic';

  return (
    <EditFieldProvider scope={props.offering} callback={update}>
      <GpuBillingNotice offering={props.offering} />
      <TabbedSection
        title={translate('Provisioning configuration')}
        actions={
          <>
            <EditSchedulesButton {...props} />
            <RemoteActions offering={props.offering} />
          </>
        }
      >
        <TabbedSection.Tab id="filtering" title={translate('Filtering')}>
          <StringEditField
            name="service_attributes.availability_zone"
            label={translate('Availability zone')}
            description={translate(
              'Default availability zone for provisioned instances.',
            )}
          />
          <StringEditField
            name="service_attributes.flavor_exclude_regex"
            label={translate('Flavor exclude regex')}
            description={translate(
              'Flavors matching this regex expression will not be pulled from the backend.',
            )}
          />
          <StringEditField
            name="service_attributes.volume_type_blacklist"
            label={translate('Blacklisted volume types')}
            description={translate(
              'List of comma-separated volume types which should not be possible to select when creating VM/Volume.',
            )}
          />
        </TabbedSection.Tab>

        <TabbedSection.Tab id="console" title={translate('Console access')}>
          <StringEditField
            name="service_attributes.console_type"
            label={translate('Console type')}
            description={translate(
              'Type of console access protocol used by OpenStack (novnc, xvpvnc, spice-html5, rdp-html5, serial). Default: novnc.',
            )}
          />
          <StringEditField
            name="service_attributes.console_domain_override"
            label={translate('Console domain override')}
            description={translate(
              'A client-accessible domain name override in case OpenStack is returning an internal domain. Leave empty to use the domain returned by OpenStack.',
            )}
          />
        </TabbedSection.Tab>

        <TabbedSection.Tab id="network" title={translate('Network')}>
          <BooleanEditField
            name="plugin_options.lbaas_enabled"
            label={translate('Enable LBaaS')}
            description={translate(
              'Enable Load Balancer as a Service (Octavia) for this offering. When enabled, the Load balancers tab will be visible in the VPC Networking section.',
            )}
          />
          <BooleanEditField
            name="plugin_options.dns_enabled"
            label={translate('Enable DNS')}
            description={translate(
              'Enable DNS as a Service (Designate) for this offering. When enabled, the DNS zones tab will be visible in the VPC Networking section.',
            )}
          />
          <CommaSeparatedListEditField
            name="service_attributes.dns_nameservers"
            label={translate('Default DNS servers')}
            description={translate(
              'Default value for new subnets DNS name servers. Should be defined as list.',
            )}
          />
          <BooleanEditField
            name="service_attributes.create_ha_routers"
            label={translate('Create highly available Neutron routers')}
          />
        </TabbedSection.Tab>

        <TabbedSection.Tab id="operations" title={translate('Operations')}>
          <BooleanEditField
            name="service_attributes.config_drive"
            label={translate('Config drive enabled by default')}
            description={translate(
              'A config drive is a small read-only disk attached to the instance at boot, used by cloud-init to deliver metadata, SSH keys and user data without going through the network metadata service (http://169.254.169.254). Enable this when guests cannot reach the metadata service — for example, when the tenant network has no DHCP or sits on an isolated segment. Leave it off when the metadata service is reachable, which is the usual case. Users can override per-instance at order time.',
            )}
          />
          <BooleanEditField
            name="service_attributes.live_resize_of_volumes_enabled"
            label={translate('Allow live volume resize')}
            description={translate(
              'Allow live volume resize of system and data volumes.',
            )}
          />
          <NumberEditField
            name="service_attributes.max_concurrent_provision_instance"
            label={translate(
              'Maximum parallel executions of provisioning operations for instances',
            )}
            description={translate('Leave empty for unlimited.')}
          />
          <NumberEditField
            name="service_attributes.max_concurrent_provision_volume"
            label={translate(
              'Maximum parallel executions of provisioning operations for volumes',
            )}
            description={translate('Leave empty for unlimited.')}
          />
          <NumberEditField
            name="service_attributes.max_concurrent_provision_snapshot"
            label={translate(
              'Maximum parallel executions of provisioning operations for snapshots',
            )}
            description={translate('Leave empty for unlimited.')}
          />
        </TabbedSection.Tab>

        <TabbedSection.Tab id="limits" title={translate('Limits')}>
          <NumberEditField
            name="plugin_options.default_internal_network_mtu"
            label={translate('Default internal network MTU')}
            description={translate(
              'MTU value for internal networks. Valid range: 68–9000. Leave empty to use the cloud default.',
            )}
          />
          {showSnapshotLimit && (
            <NumberEditField
              name="plugin_options.snapshot_size_limit_gb"
              label={translate('Snapshot size limit')}
              description={translate(
                'Additional space to apply to storage quota to be used by snapshots. Leave empty for no limit.',
              )}
              unit="GB"
            />
          )}
          <NumberEditField
            name="plugin_options.max_instances"
            label={translate('Maximum number of instances in a single tenant')}
            description={translate('Leave empty for no limit.')}
          />
          <NumberEditField
            name="plugin_options.max_volumes"
            label={translate('Maximum number of volumes in a single tenant')}
            description={translate('Leave empty for no limit.')}
          />
        </TabbedSection.Tab>

        {isFeatureVisible(ProjectFeatures.show_custom_metrics) && (
          <TabbedSection.Tab
            id="instance-metrics"
            title={translate('Instance metrics')}
          >
            <BooleanEditField
              name="plugin_options.instance_metrics_enabled"
              label={translate('Collect instance metrics')}
              description={translate(
                "Read the CPU, memory, network and disk counters of the instances in this offering's tenants, and of the volumes attached to them, from the Nova API, and show them on their projects' Metrics tab. Turning this off hides the metrics; what was collected is deleted after the archive grace period.",
              )}
            />
            <SelectEditField
              name="plugin_options.instance_metrics"
              label={translate('Metrics shown')}
              description={translate('Leave empty to show all of them.')}
              options={getInstanceMetricOptions()}
              isMulti
              simpleValue
              renderValue={(value: string[]) =>
                value?.length
                  ? getInstanceMetricOptions()
                      .filter((option) => value.includes(option.value))
                      .map((option) => option.label)
                      .join(', ')
                  : translate('All')
              }
            />
            <NumberEditField
              name="plugin_options.instance_metrics_poll_interval_minutes"
              label={translate('Polling interval')}
              description={translate(
                'How often each instance is read: 5 to 1440 minutes, every 6 hours when empty. Every read is one Nova API call per instance. People who manage an instance can have it read faster for a while.',
              )}
              unit={translate('min')}
              renderValue={(value: number) =>
                value
                  ? `${value} ${translate('min')}`
                  : translate('6 hours (default)')
              }
            />
          </TabbedSection.Tab>
        )}

        <TabbedSection.Tab id="billing" title={translate('Billing')}>
          <SelectEditField
            name="plugin_options.billing_source"
            label={translate('Compute usage source')}
            description={translate(
              'Source for OpenStack instance compute usage (cores and RAM). "Quota" (default) derives usage from instance flavors; "Placement" reads Placement allocations and can additionally bill specialty resource classes (VGPU, PCI, custom). Storage is always billed from Cinder volumes regardless of this setting.',
            )}
            options={BILLING_SOURCE_OPTIONS}
            simpleValue
            isClearable={false}
            renderValue={(val) =>
              BILLING_SOURCE_OPTIONS.find((o) => o.value === val)?.label ||
              val ||
              translate('Quota (flavor-derived)')
            }
          />
          <BooleanEditField
            name={`plugin_options.${BILL_INACTIVE_INSTANCES}`}
            label={translate('Bill stopped instances')}
            description={translate(
              'Under usage-based billing, bill the cores, RAM and other compute of instances that are not running (shut off, suspended or shelved). When off, an instance is left out of a billing interval only if it stayed stopped for the whole of it; the interval in which it stops is still billed. Paused instances and instances in error are always billed, and storage is billed either way.',
            )}
            // Unset means on: the backend bills stopped instances by default.
            format={(value: BillInactiveInstances) => value ?? true}
            renderValue={(value: BillInactiveInstances) => (
              <CheckOrX value={value ?? true} />
            )}
          />
          <BooleanEditField
            name={`plugin_options.${BILL_FLAVOR_GPUS}`}
            label={translate('Bill GPUs by flavor')}
            description={translate(
              "Bill GPUs by usage, also while an instance is stopped. The GPU model and count are read from pci_passthrough:alias in the instance's flavor, for example B200_180G:1. For each model, add a usage-based component with that name (B200_180G) as its internal name.",
            )}
          />
        </TabbedSection.Tab>

        <TabbedSection.Tab
          id="federated-access"
          title={translate('Federated access')}
        >
          <StringEditField
            name="service_attributes.federated_user_domain"
            label={translate('Federated user domain')}
            description={translate(
              'Keystone domain of users from the identity provider Waldur also uses (e.g. Keycloak). When set, members of a Waldur project are granted roles on its tenants, so they can use them with their own identity, for example in Horizon. Leave empty to disable.',
            )}
          />
          <StringEditField
            name="service_attributes.federated_member_role"
            label={translate('Federated member role')}
            description={translate(
              'Keystone role granted to project members. Default: member.',
            )}
            renderValue={(val) => val || 'member'}
          />
          <StringEditField
            name="service_attributes.federated_admin_role"
            label={translate('Federated admin role')}
            description={translate(
              "Keystone role granted to project administrators and managers, besides the member role. Default: manager. Avoid 'admin', which is cloud-wide in most OpenStack services.",
            )}
            renderValue={(val) => val || 'manager'}
          />
          <SelectEditField
            name="service_attributes.federated_user_field"
            label={translate('Federated user field')}
            description={translate(
              "Waldur user field that identifies the user in the federated user domain. The default, username, holds the identity provider's subject ID for users who signed in through it. Preferred username is read from the user's details, so the identity provider must list it in its extra fields.",
            )}
            options={FEDERATED_USER_FIELD_OPTIONS}
            simpleValue
            isClearable={false}
            renderValue={renderOptionLabel(
              FEDERATED_USER_FIELD_OPTIONS,
              'username',
            )}
          />
          <SelectEditField
            name="service_attributes.federated_user_match"
            label={translate('Federated user match')}
            description={translate(
              'How the federated user field finds the Keystone user: as its ID (UUIDs without dashes), as the third-party keystone-keycloak-backend identity driver assigns it; by name in the federated user domain; or, with Keystone federation, as the shadow user created at the first OpenStack login, by identity provider, protocol and subject.',
            )}
            options={FEDERATED_USER_MATCH_OPTIONS}
            simpleValue
            isClearable={false}
            renderValue={renderOptionLabel(FEDERATED_USER_MATCH_OPTIONS, 'id')}
          />
          <StringEditField
            name="service_attributes.federated_registration_method"
            label={translate('Federated registration method')}
            description={translate(
              'Registration method of the Waldur users to sync, the name of the identity provider they signed up through (e.g. keycloak). Other users, such as local accounts, are not looked up in Keystone. Leave empty to sync every project member.',
            )}
          />
          <StringEditField
            name="service_attributes.federated_idp_id"
            label={translate('Federated identity provider ID')}
            description={translate(
              'ID of the Keystone identity provider users sign in through. Required for Keystone federation.',
            )}
          />
          <StringEditField
            name="service_attributes.federated_protocol_id"
            label={translate('Federated protocol ID')}
            description={translate(
              'ID of the Keystone federation protocol of that identity provider. Default: openid.',
            )}
            renderValue={(val) => val || 'openid'}
          />
        </TabbedSection.Tab>

        <TabbedSection.Tab id="ip-mapping" title={translate('IP mapping')}>
          <ExternalIpsEditField
            name="secret_options.ipv4_external_ip_mapping"
            label={translate('Mapping of floating to external IPs')}
            renderValue={(value) =>
              value ? (
                <div className="whitespace-pre">
                  {value
                    .map((item) => `${item.floating_ip}: ${item.external_ip}`)
                    .join('\n')}
                </div>
              ) : (
                'N/A'
              )
            }
          />
        </TabbedSection.Tab>
      </TabbedSection>
    </EditFieldProvider>
  );
};
