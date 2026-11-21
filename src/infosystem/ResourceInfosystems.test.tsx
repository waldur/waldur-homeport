import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { infosystemBindingsList, infosystemsRetrieve } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';

import { ResourceInfosystems } from './ResourceInfosystems';

const binding = (component_name: string, infosystem = 'is-1') =>
  ({
    uuid: `b-${component_name}`,
    component: `c-${component_name}`,
    component_name,
    infosystem,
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
    vi.mocked(infosystemsRetrieve).mockResolvedValue({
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
    const { container } = renderWithProviders(
      <ResourceInfosystems resourceUuid="r1" />,
    );
    expect(await screen.findByText('e-Tax')).toBeInTheDocument();
    expect(container).toHaveTextContent(
      'Part of infosystem: e-Tax (database, backup)',
    );
    expect(infosystemBindingsList).toHaveBeenCalledWith({
      query: { resource_uuid: 'r1', is_live: true, page_size: 100 },
    });
  });

  it('renders nothing when the resource is part of no infosystem', async () => {
    vi.mocked(infosystemBindingsList).mockResolvedValue({ data: [] } as any);
    const { container } = renderWithProviders(
      <ResourceInfosystems resourceUuid="r1" />,
    );
    await vi.waitFor(() => expect(infosystemBindingsList).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    expect(infosystemsRetrieve).not.toHaveBeenCalled();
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
