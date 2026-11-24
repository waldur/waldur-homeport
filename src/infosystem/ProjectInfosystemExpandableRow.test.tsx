import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemBindingsCount,
  infosystemBindingsList,
  infosystemDependenciesList,
  infosystemsAnalysisRetrieve,
  infosystemsEstimate,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';
import { useProject } from '@/workspace/hooks';

import {
  groupByComponent,
  ProjectInfosystemExpandableRow,
} from './ProjectInfosystemExpandableRow';

const ROW = {
  uuid: 'is-1',
  name: 'Citizen portal',
  project: 'p-1',
  external_ref: 'RIHA-1001',
} as any;

const binding = (component: string, resource: string) => ({
  component_name: component,
  resource_name: resource,
  scope_name: '',
});

describe('ProjectInfosystemExpandableRow', () => {
  const features = ENV.FEATURES;
  afterEach(() => {
    ENV.FEATURES = features;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useProject).mockReturnValue({ uuid: 'p-1' } as any);
    vi.mocked(infosystemBindingsList).mockResolvedValue({
      data: [
        binding('web', 'web-2'),
        binding('web', 'web-1'),
        binding('db', 'db-1'),
      ],
    } as any);
    const headers = new Headers({ 'x-result-count': '5' });
    vi.mocked(infosystemBindingsCount).mockResolvedValue({
      response: { headers },
      headers,
    } as any);
    vi.mocked(infosystemDependenciesList).mockResolvedValue({
      data: [
        {
          from_component_name: 'web',
          to_component_name: 'api',
          port: 8080,
          dismissed: false,
        },
        {
          from_component_name: 'mail',
          to_component_name: 'api',
          port: 25,
          dismissed: false,
        },
      ],
    } as any);
    vi.mocked(infosystemsAnalysisRetrieve).mockResolvedValue({
      data: { single_points_of_failure: ['db', 'api'] },
    } as any);
    vi.mocked(infosystemsEstimate).mockResolvedValue({
      data: {
        resources: [
          { project_uuid: 'p-1', current: '10.00' },
          { project_uuid: 'p-2', current: '99.00' },
          { project_uuid: 'p-1', current: '5.50' },
        ],
      },
    } as any);
  });

  it('groups the resources by component, in order', () => {
    expect(
      groupByComponent([
        binding('web', 'web-2'),
        binding('db', 'db-1'),
        binding('web', 'web-1'),
      ] as any),
    ).toEqual(['db: db-1', 'web: web-1, web-2']);
  });

  it('shows what the infosystem holds in the project, with the modules on', async () => {
    ENV.FEATURES = {
      infosystem: { enabled: true, resilience: true, cost_estimation: true },
    } as any;
    renderWithProviders(<ProjectInfosystemExpandableRow row={ROW} />);
    expect(
      await screen.findByText('db: db-1; web: web-1, web-2'),
    ).toBeInTheDocument();
    // 5 live bindings, 3 of them here.
    expect(await screen.findByText('2')).toBeInTheDocument();
    expect(screen.getByText('web → api on port 8080')).toBeInTheDocument();
    expect(screen.queryByText(/mail → api/)).not.toBeInTheDocument();
    expect(await screen.findByText('db')).toBeInTheDocument();
    expect(await screen.findByText(/15\.50/)).toBeInTheDocument();
  });

  it('asks for neither analysis nor estimate with the modules off', async () => {
    ENV.FEATURES = { infosystem: { enabled: true } } as any;
    renderWithProviders(<ProjectInfosystemExpandableRow row={ROW} />);
    expect(
      await screen.findByText('db: db-1; web: web-1, web-2'),
    ).toBeInTheDocument();
    expect(infosystemsAnalysisRetrieve).not.toHaveBeenCalled();
    expect(infosystemsEstimate).not.toHaveBeenCalled();
    expect(
      screen.queryByText('Single points of failure here'),
    ).not.toBeInTheDocument();
  });
});
