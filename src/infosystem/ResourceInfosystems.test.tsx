import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemBindingsList,
  infosystemComponentsRetrieve,
  infosystemEnvironmentsRetrieve,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';

import { ResourceInfosystems } from './ResourceInfosystems';

const binding = (component_name: string, infosystem = 'is-1') =>
  ({
    uuid: `b-${component_name}`,
    component: `c-${component_name}`,
    component_name,
    environment: infosystem,
    resource_uuid: 'r1',
    resource_name: 'etax-db',
    is_live: true,
  }) as any;

describe('ResourceInfosystems', () => {
  let features;
  beforeEach(() => {
    vi.clearAllMocks();
    features = ENV.FEATURES;
    ENV.FEATURES = { infosystem: { enabled: true } } as any;
    vi.mocked(infosystemEnvironmentsRetrieve).mockResolvedValue({
      data: { uuid: 'is-1', name: 'e-Tax' },
    } as any);
  });
  afterEach(() => {
    ENV.FEATURES = features;
  });

  it('names the infosystem and the components the resource is bound to', async () => {
    vi.mocked(infosystemBindingsList).mockResolvedValue({
      data: [binding('database'), binding('backup')],
    } as any);
    renderWithProviders(<ResourceInfosystems resourceUuid="r1" />);
    expect(
      await screen.findByRole('link', { name: 'e-Tax › database, backup' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Part of infosystem')).toHaveClass('sr-only');
    expect(infosystemBindingsList).toHaveBeenCalledWith({
      query: { resource_uuid: 'r1', is_live: true, page: 1, page_size: 300 },
    });
  });

  it('gives the role of the one component, and marks it when the resource is its only one', async () => {
    vi.mocked(infosystemBindingsList).mockResolvedValue({
      data: [binding('database')],
    } as any);
    vi.mocked(infosystemComponentsRetrieve).mockResolvedValue({
      data: {
        uuid: 'c-database',
        role: 'database',
        kind: 'bound',
        live_bindings_count: 1,
      },
    } as any);
    renderWithProviders(<ResourceInfosystems resourceUuid="r1" />);
    expect(await screen.findByText('Database')).toBeInTheDocument();
    expect(screen.getByTestId('spof-tag')).toHaveTextContent('SPOF');
  });

  it('shows the first infosystem, and the others behind +N', async () => {
    vi.mocked(infosystemBindingsList).mockResolvedValue({
      data: [binding('database'), binding('archive', 'is-2')],
    } as any);
    vi.mocked(infosystemEnvironmentsRetrieve).mockImplementation(({ path }) =>
      Promise.resolve({
        data: {
          uuid: path.uuid,
          name: path.uuid === 'is-1' ? 'e-Tax' : 'Archive',
        },
      } as any),
    );
    renderWithProviders(<ResourceInfosystems resourceUuid="r1" />);
    expect(
      await screen.findByRole('link', { name: 'e-Tax › database' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Archive/)).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: '1 more infosystems' }),
    );
    expect(
      await screen.findByRole('link', { name: 'Archive › archive' }),
    ).toBeInTheDocument();
  });

  it('renders nothing when the resource is part of no infosystem', async () => {
    vi.mocked(infosystemBindingsList).mockResolvedValue({ data: [] } as any);
    const { container } = renderWithProviders(
      <ResourceInfosystems resourceUuid="r1" />,
    );
    await vi.waitFor(() => expect(infosystemBindingsList).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    expect(infosystemEnvironmentsRetrieve).not.toHaveBeenCalled();
  });

  it('asks nothing while infosystems are off', () => {
    ENV.FEATURES = {} as any;
    const { container } = renderWithProviders(
      <ResourceInfosystems resourceUuid="r1" />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(infosystemBindingsList).not.toHaveBeenCalled();
  });
});
