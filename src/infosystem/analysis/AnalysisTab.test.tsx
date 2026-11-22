import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { infosystemsAnalysisRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { AnalysisTab } from './AnalysisTab';

const INFOSYSTEM = { uuid: 'is-1', name: 'e-Tax' } as any;

const SHOWN = {
  uuid: 'c-1',
  name: 'web',
  role: 'application',
  kind: 'bound',
  details_hidden: false,
  live_bindings: [
    {
      uuid: 'b-1',
      resource_uuid: 'r-1',
      resource_name: 'web-1',
      scope_kind: '',
      scope_name: '',
      origin: 'selector',
    },
  ],
  count: 1,
  expected_min: 2,
  expected_max: null,
  drift: ['below_min'],
  single_point_of_failure: true,
  held_elsewhere: [],
  declared: {},
};

const HIDDEN = {
  uuid: 'c-2',
  name: 'shared db',
  role: 'database',
  kind: 'bound',
  details_hidden: true,
  live_bindings: null,
  count: null,
  expected_min: null,
  expected_max: null,
  drift: null,
  single_point_of_failure: null,
  held_elsewhere: null,
  declared: null,
};

const ANALYSIS = {
  components: [SHOWN, HIDDEN],
  sites: ['EE02'],
  components_without_site: [],
  single_points_of_failure: ['web'],
  availability: { status: 'unknown', missing_promises: ['VMs'], reason: '' },
};

describe('AnalysisTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(infosystemsAnalysisRetrieve).mockResolvedValue({
      data: ANALYSIS,
    } as any);
  });

  it('names a component reaching outside the user projects only', async () => {
    renderWithProviders(
      <AnalysisTab infosystem={INFOSYSTEM} canManage={false} />,
    );
    expect(await screen.findByText('shared db')).toBeInTheDocument();
    expect(
      screen.getByText('Connected to resources outside your projects'),
    ).toBeInTheDocument();
    expect(screen.getByText('Database · Bound')).toBeInTheDocument();
    // The shown component keeps its findings, without a total of hidden ones.
    expect(screen.getByText('1 (expected ≥ 2)')).toBeInTheDocument();
    expect(screen.getByText('Below minimum')).toBeInTheDocument();
    expect(screen.queryByText(/visible to you/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Yes')).toHaveLength(1);
    expect(
      screen.getByText(
        'Components connected to resources outside your projects are not counted.',
      ),
    ).toBeInTheDocument();
  });

  it('says nothing about hidden components when there are none', async () => {
    vi.mocked(infosystemsAnalysisRetrieve).mockResolvedValue({
      data: { ...ANALYSIS, components: [SHOWN] },
    } as any);
    renderWithProviders(
      <AnalysisTab infosystem={INFOSYSTEM} canManage={false} />,
    );
    expect(await screen.findByText('Application · Bound')).toBeInTheDocument();
    expect(
      screen.queryByText('Connected to resources outside your projects'),
    ).not.toBeInTheDocument();
  });
});
