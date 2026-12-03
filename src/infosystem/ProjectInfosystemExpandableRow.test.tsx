import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemBindingsCount,
  infosystemBindingsList,
  infosystemDependenciesList,
  infosystemEnvironmentsAnalysisRetrieve,
  infosystemEnvironmentsEstimate,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';
import { useProject } from '@/workspace/hooks';

import { ProjectInfosystemExpandableRow } from './ProjectInfosystemExpandableRow';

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
  bound_at: '2026-11-20T10:00:00Z',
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
    vi.mocked(infosystemEnvironmentsAnalysisRetrieve).mockResolvedValue({
      data: {
        single_points_of_failure: [
          { name: 'db', reason: 'single-copy' },
          { name: 'api', reason: 'single-copy' },
        ],
      },
    } as any);
    vi.mocked(infosystemEnvironmentsEstimate).mockResolvedValue({
      data: {
        resources: [
          { project_uuid: 'p-1', current: '10.00' },
          { project_uuid: 'p-2', current: '99.00' },
          { project_uuid: 'p-1', current: '5.50' },
        ],
      },
    } as any);
  });

  it('shows the resources and dependencies of the project as tables', async () => {
    ENV.FEATURES = {
      infosystem: { enabled: true, resilience: true, cost_estimation: true },
    } as any;
    renderWithProviders(<ProjectInfosystemExpandableRow row={ROW} />);
    // Resources, sorted by component then name.
    const rows = await screen.findAllByRole('row');
    expect(rows.map((r) => r.textContent).slice(1, 4)).toEqual([
      expect.stringMatching(/^db-1db/),
      expect.stringMatching(/^web-1web/),
      expect.stringMatching(/^web-2web/),
    ]);
    expect(screen.getByText('Resources (3)')).toBeInTheDocument();
    // 5 live bindings, 3 of them here.
    expect(await screen.findByText('2')).toBeInTheDocument();
    expect(await screen.findByText(/15\.50/)).toBeInTheDocument();
    // db is a single point of failure; web is not.
    await vi.waitFor(() => {
      const [, db, web] = screen.getAllByRole('row');
      expect(db.textContent).toMatch(/Yes/);
      expect(web.textContent).toMatch(/No/);
    });
    expect(screen.getByText('Dependencies (1)')).toBeInTheDocument();
  });

  it('asks for neither analysis nor estimate with the modules off', async () => {
    ENV.FEATURES = { infosystem: { enabled: true } } as any;
    renderWithProviders(<ProjectInfosystemExpandableRow row={ROW} />);
    expect(await screen.findByText('Resources (3)')).toBeInTheDocument();
    expect(infosystemEnvironmentsAnalysisRetrieve).not.toHaveBeenCalled();
    expect(infosystemEnvironmentsEstimate).not.toHaveBeenCalled();
    expect(
      screen.queryByText('Single point of failure'),
    ).not.toBeInTheDocument();
  });
});
