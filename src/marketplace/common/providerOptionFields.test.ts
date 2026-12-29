import { describe, expect, it } from 'vitest';

import { getProviderOptionFields } from './providerOptionFields';

describe('getProviderOptionFields', () => {
  it('has the fields of the types the shared form has none for', () => {
    expect(Object.keys(getProviderOptionFields(undefined)).sort()).toEqual([
      'ipsec_vpn_config',
      'k8s_cluster_config',
      'k8s_egress_rules',
      'release',
      'resource_reference',
      'secret',
      'select_multiple_openstack_instances',
      'select_multiple_openstack_tenants',
      'select_openstack_instance',
      'select_openstack_tenant',
      'storage_folder_manager',
    ]);
  });
});
