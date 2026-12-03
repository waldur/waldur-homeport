import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form } from 'react-final-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplacePublicOfferingsList } from 'waldur-js-client';

import { INSTANCE_TYPE } from '@/openstack/constants';

import { TenantCloudStep } from './TenantCloudStep';

const aggregate = {
  uuid: 'entry',
  name: 'Virtual machine in Cloud',
  type: INSTANCE_TYPE,
  parent_uuid: 'cloud',
  parent_name: 'Cloud',
  scope_uuid: null,
  shared: true,
} as any;

const tenantOffering = (name: string, state = 'OK') =>
  ({
    uuid: `vm-${name}`,
    name: `Virtual machine in ${name}`,
    type: INSTANCE_TYPE,
    parent_uuid: 'cloud',
    scope_uuid: `tenant-${name}`,
    scope_name: name,
    scope_state: state,
    shared: false,
    quotas: [{ name: 'vcpu', usage: 1, limit: 8 }],
  }) as any;

const respond = (offerings) =>
  vi.mocked(marketplacePublicOfferingsList).mockResolvedValue({
    data: offerings,
    response: {
      headers: new Headers({ 'x-result-count': String(offerings.length) }),
    },
  } as any);

const renderStep = (project: { uuid: string } | null = { uuid: 'project' }) => {
  let values: any;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <Form
        onSubmit={() => undefined}
        initialValues={{ offering: aggregate, project }}
        subscription={{ values: true }}
        render={({ values: current }) => {
          values = current;
          return (
            <TenantCloudStep
              id="step-cloud-region"
              offering={aggregate}
              aggregate={aggregate}
              params={{ type: INSTANCE_TYPE }}
            />
          );
        }}
      />
    </QueryClientProvider>,
  );
  return () => values;
};

describe('TenantCloudStep', () => {
  beforeEach(() => vi.clearAllMocks());

  it('asks for the project’s tenants of the cloud the entry stands for', async () => {
    respond([tenantOffering('A'), tenantOffering('B')]);
    renderStep();
    await screen.findByText('A');
    expect(
      vi.mocked(marketplacePublicOfferingsList).mock.calls[0][0].query,
    ).toMatchObject({
      project_uuid: 'project',
      parent_uuid: 'cloud',
      shared: false,
      type: [INSTANCE_TYPE],
    });
  });

  it('preselects nothing when the project has several tenants', async () => {
    respond([tenantOffering('A'), tenantOffering('B')]);
    const values = renderStep();
    await screen.findByText('B');
    expect(values().offering.uuid).toBe('entry');
    expect(screen.getAllByRole('radio').some((r: any) => r.checked)).toBe(
      false,
    );
  });

  it('orders from the tenant the user picks', async () => {
    respond([tenantOffering('A'), tenantOffering('B')]);
    const values = renderStep();
    await userEvent.click(await screen.findByText('B'));
    await waitFor(() => expect(values().offering.uuid).toBe('vm-B'));
  });

  it('takes the only tenant when there is one', async () => {
    respond([tenantOffering('A')]);
    const values = renderStep();
    await waitFor(() => expect(values().offering.uuid).toBe('vm-A'));
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('does not offer a tenant that cannot take new resources', async () => {
    respond([tenantOffering('A'), tenantOffering('B', 'Erred')]);
    renderStep();
    await screen.findByText('B');
    const [usable, erred] = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(usable.disabled).toBe(false);
    expect(erred.disabled).toBe(true);
  });

  it('says so when the project has no tenant of the cloud', async () => {
    respond([]);
    const values = renderStep();
    expect(
      await screen.findByText('This project has no private cloud in Cloud.'),
    ).toBeTruthy();
    expect(values().offering.uuid).toBe('entry');
  });

  it('does not choose an only tenant that cannot take new resources', async () => {
    respond([tenantOffering('A', 'Erred')]);
    const values = renderStep();
    expect(
      await screen.findByText(
        /only private cloud in Cloud cannot take new resources/,
      ),
    ).toBeTruthy();
    expect(values().offering.uuid).toBe('entry');
  });

  it('asks for a project before listing tenants', async () => {
    respond([tenantOffering('A')]);
    renderStep(null);
    expect(
      await screen.findByText(
        'Choose a project to see its private clouds in Cloud.',
      ),
    ).toBeTruthy();
    expect(vi.mocked(marketplacePublicOfferingsList)).not.toHaveBeenCalled();
  });
});
