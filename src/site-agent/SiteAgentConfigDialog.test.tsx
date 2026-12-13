import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceProviderOfferingsList,
  marketplaceServiceProvidersGenerateSiteAgentConfig,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { SiteAgentConfigDialog } from './SiteAgentConfigDialog';

const renderDialog = () =>
  renderWithProviders(
    <SiteAgentConfigDialog
      resolve={{
        provider: { uuid: 'provider-uuid' },
        fixedOffering: { uuid: 'offering-uuid', name: 'HPC cluster' },
      }}
    />,
  );

const renderProviderDialog = () =>
  renderWithProviders(
    <SiteAgentConfigDialog
      resolve={{
        provider: { uuid: 'provider-uuid', customer_uuid: 'customer-uuid' },
      }}
    />,
  );

describe('SiteAgentConfigDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(
      marketplaceServiceProvidersGenerateSiteAgentConfig,
    ).mockResolvedValue({ data: 'offerings: []\n' } as any);
    vi.mocked(marketplaceProviderOfferingsList).mockResolvedValue({
      data: [
        { uuid: 'cluster-q', name: 'cluster-q' },
        { uuid: 'cluster-u', name: 'cluster-u' },
      ],
    } as any);
  });

  const sentBody = async () => {
    await userEvent.click(
      screen.getByRole('button', { name: 'Generate Configuration' }),
    );
    await waitFor(() =>
      expect(
        marketplaceServiceProvidersGenerateSiteAgentConfig,
      ).toHaveBeenCalled(),
    );
    return vi.mocked(marketplaceServiceProvidersGenerateSiteAgentConfig).mock
      .calls[0][0].body;
  };

  it('generates the whole configuration by default', async () => {
    renderDialog();
    expect(
      screen.getByLabelText('Include SLURM policy settings'),
    ).toBeInTheDocument();
    const body = await sentBody();
    expect(body).not.toHaveProperty('configuration_source');
    expect(body.include_policy_settings).toBe(true);
  });

  it('asks for a file that reads the configuration from Waldur', async () => {
    renderDialog();
    await userEvent.click(screen.getByLabelText(/Read from Waldur/));
    expect(
      screen.queryByLabelText('Include SLURM policy settings'),
    ).not.toBeInTheDocument();
    const body = await sentBody();
    expect(body).toMatchObject({
      offering_uuids: ['offering-uuid'],
      configuration_source: 'waldur',
    });
    expect(body).not.toHaveProperty('include_policy_settings');
  });

  it('selects the offerings of a cluster by backend ID prefix', async () => {
    renderProviderDialog();
    await userEvent.click(await screen.findByLabelText(/By backend ID/));
    const generate = screen.getByRole('button', {
      name: 'Generate Configuration',
    });
    expect(generate).toBeDisabled();
    await userEvent.type(screen.getByTestId('backend-id'), ' cluster- ');
    const body = await sentBody();
    expect(body).toEqual(
      expect.objectContaining({ backend_id_startswith: 'cluster-' }),
    );
    expect(body).not.toHaveProperty('offering_uuids');
    expect(body).not.toHaveProperty('backend_id');
  });

  it('matches a backend ID exactly', async () => {
    renderProviderDialog();
    await userEvent.click(await screen.findByLabelText(/By backend ID/));
    await userEvent.selectOptions(
      screen.getByTestId('backend-id-match'),
      'exact',
    );
    await userEvent.type(screen.getByTestId('backend-id'), 'cluster-q');
    const body = await sentBody();
    expect(body).toEqual(expect.objectContaining({ backend_id: 'cluster-q' }));
    expect(body).not.toHaveProperty('backend_id_startswith');
  });

  it('still picks offerings one by one by default', async () => {
    renderProviderDialog();
    await userEvent.click(await screen.findByLabelText(/cluster-u/));
    const body = await sentBody();
    expect(body.offering_uuids).toEqual(['cluster-u']);
  });

  it("lists the provider's site agent offerings, billable and shared or not", async () => {
    renderProviderDialog();
    expect(await screen.findByLabelText(/cluster-q/)).toBeInTheDocument();
    const query = vi.mocked(marketplaceProviderOfferingsList).mock.calls[0][0]
      .query;
    expect(query).toMatchObject({
      customer_uuid: 'customer-uuid',
      type: ['Marketplace.SiteAgent'],
      page: 1,
    });
    expect(query).not.toHaveProperty('billable');
    expect(query).not.toHaveProperty('shared');
    expect(query.state).not.toContain('Archived');
    expect(query.state).toEqual(
      expect.arrayContaining(['Draft', 'Active', 'Paused', 'Unavailable']),
    );
  });

  it('loads no list for a dialog opened for one offering', async () => {
    renderDialog();
    expect(await screen.findByText('HPC cluster')).toBeInTheDocument();
    expect(marketplaceProviderOfferingsList).not.toHaveBeenCalled();
  });

  it('suggests a neutral backend ID', async () => {
    renderProviderDialog();
    await userEvent.click(await screen.findByLabelText(/By backend ID/));
    expect(screen.getByTestId('backend-id')).toHaveAttribute(
      'placeholder',
      'cluster-',
    );
  });

  it('names the file the generated header names in its next steps', async () => {
    renderDialog();
    await sentBody();
    expect(
      await screen.findByText(
        /Save this file on the agent host as \/etc\/waldur\/waldur-site-agent-config\.yaml/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/config\.yaml in your/)).not.toBeInTheDocument();
  });
});
