import { describe, expect, it } from 'vitest';

import { getResourceTabs } from './fetchData';

const tabKeys = (resource: any, offering: any, metricsCount = 0) =>
  getResourceTabs({
    resource: { uuid: 'res-1', ...resource },
    offering: { uuid: 'off-1', ...offering },
    scope: null,
    lexisLinksCount: 0,
    robotAccountsCount: 0,
    metricsCount,
    isStaff: false,
  }).map((tab) => tab.key);

describe('getResourceTabs: API keys', () => {
  it('shows the tab for a resource that reports keys', () => {
    expect(tabKeys({ has_api_keys: true }, {})).toContain('api-keys');
  });

  it('leaves it out for a resource without keys', () => {
    expect(tabKeys({ has_api_keys: false }, {})).not.toContain('api-keys');
  });

  it('shows it for a resource without keys when the offering manages them', () => {
    // A new resource there starts with none; the tab is where one is requested.
    expect(
      tabKeys(
        { has_api_keys: false },
        { plugin_options: { enable_api_key_provisioning: true } },
      ),
    ).toContain('api-keys');
  });

  it('leaves it out when the offering hides it', () => {
    expect(
      tabKeys(
        { has_api_keys: true },
        { plugin_options: { hide_api_keys_tab: true } },
      ),
    ).not.toContain('api-keys');
  });
});

describe('getResourceTabs: S3 bucket browser', () => {
  it('is not shown unless the offering enables it', () => {
    expect(tabKeys({ has_api_keys: true }, {})).not.toContain('buckets');
  });

  it('is shown when the offering enables it', () => {
    expect(
      tabKeys(
        { has_api_keys: true },
        { plugin_options: { enable_s3_browser: true } },
      ),
    ).toContain('buckets');
  });
});

describe('getResourceTabs: metrics', () => {
  it("shows the tab when the resource's offering reports metrics", () => {
    expect(tabKeys({}, {}, 2)).toContain('metrics');
  });

  it('leaves it out otherwise', () => {
    expect(tabKeys({}, {}, 0)).not.toContain('metrics');
  });
});

describe('getResourceTabs: HPC workspace', () => {
  const hpcTabKeys = (hpcFirecrest: boolean) =>
    getResourceTabs({
      resource: { uuid: 'res-1' } as any,
      offering: { uuid: 'off-1' } as any,
      scope: null,
      lexisLinksCount: 0,
      robotAccountsCount: 0,
      hpcWorkspace: true,
      hpcFirecrest,
      isStaff: false,
    })
      .map((tab) => tab.key)
      .filter((key) => key.startsWith('hpc-'));

  it('offers every view on FirecREST', () => {
    expect(hpcTabKeys(true)).toEqual([
      'hpc-jobs',
      'hpc-files',
      'hpc-insights',
      'hpc-cluster',
      'hpc-software',
    ]);
  });

  it('leaves out files and the cluster with a cluster monitor only', () => {
    expect(hpcTabKeys(false)).toEqual([
      'hpc-jobs',
      'hpc-insights',
      'hpc-software',
    ]);
  });
});

describe('getResourceTabs: OpenStack tenant networking', () => {
  const networkingKeys = (pluginOptions: any) => {
    const tabs = getResourceTabs({
      resource: { uuid: 'res-1', offering_type: 'OpenStack.Tenant' } as any,
      offering: { uuid: 'off-1', plugin_options: pluginOptions } as any,
      scope: { resource_type: 'OpenStack.Tenant' },
      lexisLinksCount: 0,
      robotAccountsCount: 0,
      isStaff: false,
    });
    const networking: any = tabs.find((tab) => tab.key === 'networking');
    return networking.children.map((child) => child.key);
  };

  it('leaves out DNS zones and load balancers the cloud does not offer', () => {
    const keys = networkingKeys({});
    expect(keys).not.toContain('dns_zones');
    expect(keys).not.toContain('load_balancers');
    expect(keys).toContain('networks');
  });

  it('shows DNS zones when the offering enables DNS', () => {
    const keys = networkingKeys({ dns_enabled: true });
    expect(keys).toContain('dns_zones');
    expect(keys).not.toContain('load_balancers');
  });

  it('shows load balancers when the offering enables LBaaS', () => {
    const keys = networkingKeys({ lbaas_enabled: true });
    expect(keys).toContain('load_balancers');
    expect(keys).not.toContain('dns_zones');
  });
});
