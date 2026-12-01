import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useRef } from 'react';
import {
  marketplaceResourcesList,
  openstackNetworksList,
} from 'waldur-js-client';

import { MAX_PAGE_SIZE } from '@/core/api';
import { UI_STALE_TIME } from '@/core/constants';
import { FormGroup, SelectField } from '@/form';
import { translate } from '@/i18n';

import { DatacenterConfiguration } from './k8s-types';

interface K8sVpcPickerProps {
  datacenter: DatacenterConfiguration;
  // The project of the order or resource, whose VPCs are offered. The
  // server checks the VPC against it, so no other scope is listed.
  projectUuid?: string;
  // VPCs the other datacenters use, which this one cannot take.
  usedVpcUuids: string[];
  onUpdate: (datacenter: DatacenterConfiguration) => void;
}

/**
 * Picks the VPC of a site from the project's existing ones, then optionally
 * a network and a subnet of it (infrastructure_mode customer_vpc). The VPC's
 * site becomes the datacenter's OpenStack infrastructure, which the flavors
 * are listed from.
 */
export const K8sVpcPicker: React.FC<K8sVpcPickerProps> = ({
  datacenter,
  projectUuid,
  usedVpcUuids,
  onUpdate,
}) => {
  // VPCs are OpenStack tenant resources; only those in state OK can host
  // nodes. Every datacenter asks with the same key, so this is one request.
  const { data: availableVpcs = [], isLoading: loadingVpcs } = useQuery({
    queryKey: ['k8s-project-vpcs', projectUuid],
    queryFn: () =>
      marketplaceResourcesList({
        query: {
          offering_type: 'OpenStack.Tenant',
          state: ['OK'],
          page_size: MAX_PAGE_SIZE,
          project_uuid: projectUuid,
        },
      }).then((response) => response.data),
    enabled: Boolean(projectUuid),
    staleTime: UI_STALE_TIME,
  });

  // A VPC that is not among the project's (another project was picked, or
  // the VPC is gone) is dropped, so the form asks for one again rather than
  // passing it on for the server to refuse.
  const datacenterRef = useRef(datacenter);
  datacenterRef.current = datacenter;
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;
  const pickedVpc = datacenter.vpc?.uuid;
  const vpcsLoaded = Boolean(projectUuid) && !loadingVpcs;
  const pickedIsListed = availableVpcs.some((vpc) => vpc.uuid === pickedVpc);
  useEffect(() => {
    if (pickedVpc && vpcsLoaded && !pickedIsListed) {
      onUpdateRef.current({
        ...datacenterRef.current,
        vpc: undefined,
        network: undefined,
        subnet: undefined,
      });
    }
  }, [pickedVpc, vpcsLoaded, pickedIsListed]);

  const selectedVpc = availableVpcs.find(
    (vpc) => vpc.uuid === datacenter.vpc?.uuid,
  );
  // The VPC resource's scope is its OpenStack tenant.
  const tenantUuid = selectedVpc?.resource_uuid;

  const { data: networks = [], isLoading: loadingNetworks } = useQuery({
    queryKey: ['k8s-vpc-networks', tenantUuid],
    queryFn: () =>
      openstackNetworksList({
        query: {
          tenant_uuid: tenantUuid,
          is_external: false,
          page_size: MAX_PAGE_SIZE,
        },
      }).then((response) => response.data),
    enabled: Boolean(tenantUuid),
    staleTime: UI_STALE_TIME,
  });
  const selectedNetwork = networks.find(
    (network) => network.uuid === datacenter.network?.uuid,
  );

  const handleVpcChange = (vpcUuid: string) => {
    const vpc = availableVpcs.find((item) => item.uuid === vpcUuid);
    const sameSite =
      vpc && vpc.offering_uuid === datacenter.openstack_infrastructure?.uuid;
    onUpdate({
      ...datacenter,
      vpc: vpc
        ? { uuid: vpc.uuid, name: vpc.name, backend_id: vpc.backend_id }
        : undefined,
      openstack_infrastructure: vpc
        ? { uuid: vpc.offering_uuid, name: vpc.offering_name }
        : undefined,
      network: undefined,
      subnet: undefined,
      // Flavors are the site's: another site's VPC needs them picked again.
      node_groups: sameSite
        ? datacenter.node_groups
        : datacenter.node_groups.map((group) => ({
            ...group,
            openstack_flavor: undefined,
          })),
    });
  };

  const handleNetworkChange = (networkUuid: string) => {
    const network = networks.find((item) => item.uuid === networkUuid);
    onUpdate({
      ...datacenter,
      network: network ? { uuid: network.uuid, name: network.name } : undefined,
      subnet: undefined,
    });
  };

  const handleSubnetChange = (subnetUuid: string) => {
    const subnet = selectedNetwork?.subnets?.find(
      (item) => item.uuid === subnetUuid,
    );
    onUpdate({
      ...datacenter,
      subnet: subnet
        ? { uuid: subnet.uuid, name: subnet.name, cidr: subnet.cidr }
        : undefined,
    });
  };

  return (
    // A row each: the network and subnet names carry the VPC's and the
    // subnet its CIDR, which columns side by side cut off.
    <div>
      <div>
        <FormGroup
          label={translate('VPC')}
          description={translate(
            "One of the project's VPCs; its site hosts this datacenter",
          )}
          required
          space={4}
        >
          <SelectField
            input={{
              value: datacenter.vpc?.uuid || '',
              onChange: handleVpcChange,
              onBlur: () => {},
            }}
            placeholder={
              projectUuid
                ? translate('Select VPC...')
                : translate('Select a project first')
            }
            simpleValue
            isLoading={loadingVpcs && Boolean(projectUuid)}
            isDisabled={!projectUuid || loadingVpcs}
            noOptionsMessage={() => translate('The project has no VPCs')}
            options={availableVpcs
              .filter((vpc) => !usedVpcUuids.includes(vpc.uuid))
              .map((vpc) => ({
                value: vpc.uuid,
                label: `${vpc.name} (${vpc.offering_name})`,
              }))}
          />
        </FormGroup>
      </div>
      <FormGroup
        label={translate('Network')}
        description={translate('Optional: the VPC network for the nodes')}
        space={4}
      >
        <SelectField
          input={{
            value: datacenter.network?.uuid || '',
            onChange: handleNetworkChange,
            onBlur: () => {},
          }}
          placeholder={translate('Select network...')}
          simpleValue
          isClearable
          isLoading={loadingNetworks && Boolean(tenantUuid)}
          isDisabled={!tenantUuid}
          options={networks.map((network) => ({
            value: network.uuid,
            label: network.name,
          }))}
        />
      </FormGroup>
      <FormGroup
        label={translate('Subnet')}
        description={translate('Optional: a subnet of that network')}
        space={4}
      >
        <SelectField
          input={{
            value: datacenter.subnet?.uuid || '',
            onChange: handleSubnetChange,
            onBlur: () => {},
          }}
          placeholder={translate('Select subnet...')}
          simpleValue
          isClearable
          isDisabled={!selectedNetwork}
          options={(selectedNetwork?.subnets || []).map((subnet) => ({
            value: subnet.uuid,
            label: subnet.cidr
              ? `${subnet.name} (${subnet.cidr})`
              : subnet.name,
          }))}
        />
      </FormGroup>
    </div>
  );
};
