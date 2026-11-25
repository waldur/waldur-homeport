import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

  it('lists a resource held by two components of other infosystems', async () => {
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const held = (component_name: string) => ({
      resource_uuid: 'r-db',
      resource_name: 'db-1',
      component_name,
      infosystem_name: 'Archive',
    });
    vi.mocked(infosystemsAnalysisRetrieve).mockResolvedValue({
      data: {
        ...ANALYSIS,
        components: [
          { ...SHOWN, held_elsewhere: [held('primary'), held('replica')] },
        ],
      },
    } as any);
    renderWithProviders(
      <AnalysisTab infosystem={INFOSYSTEM} canManage={false} />,
    );
    expect(
      await screen.findByText('db-1 is bound to replica of Archive'),
    ).toBeInTheDocument();
    expect(
      error.mock.calls.some((call) => String(call[0]).includes('same key')),
    ).toBe(false);
    error.mockRestore();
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

  it('folds the volume components under their machine row', async () => {
    const machine = {
      ...SHOWN,
      uuid: 'c-3',
      name: 'db',
      role: 'database',
      single_point_of_failure: false,
      drift: [],
    };
    const volumes = {
      ...SHOWN,
      uuid: 'c-4',
      name: 'db volumes',
      role: 'other',
      count: 2,
      expected_min: null,
      drift: [],
      single_point_of_failure: true,
      live_bindings: [
        { ...SHOWN.live_bindings[0], uuid: 'b-2', resource_name: 'db-1-data' },
        {
          ...SHOWN.live_bindings[0],
          uuid: 'b-3',
          resource_name: 'db-1-system',
        },
      ],
    };
    vi.mocked(infosystemsAnalysisRetrieve).mockResolvedValue({
      data: {
        ...ANALYSIS,
        components: [machine, volumes],
        single_points_of_failure: ['db volumes'],
      },
    } as any);
    renderWithProviders(
      <AnalysisTab infosystem={INFOSYSTEM} canManage={false} />,
    );
    const toggle = await screen.findByRole('button', { name: /\+ 2 volumes/ });
    // Not a row of its own.
    expect(screen.queryByText('db volumes')).not.toBeInTheDocument();
    // Its volumes make the machine a single point of failure.
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('db volumes')).toBeInTheDocument();
    expect(screen.getByText(/db-1-data, db-1-system/)).toBeInTheDocument();
  });

  it('shows the owner of a shared component and warns of broken ones', async () => {
    const reference = {
      ...SHOWN,
      uuid: 'c-3',
      name: 'shared lb',
      role: 'load-balancer',
      kind: 'reference',
      drift: [],
      referenced: {
        component_uuid: 'owner-lb',
        component_name: 'registry-lb',
        infosystem_uuid: 'is-7',
        infosystem_name: 'Population registry',
      },
      broken: false,
    };
    vi.mocked(infosystemsAnalysisRetrieve).mockResolvedValue({
      data: {
        ...ANALYSIS,
        components: [SHOWN, reference],
        broken_references: ['old queue'],
      },
    } as any);
    renderWithProviders(
      <AnalysisTab infosystem={INFOSYSTEM} canManage={false} />,
    );
    expect(
      await screen.findByText('Load balancer · Shared'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('shared-from')).toHaveTextContent(
      'registry-lb in Population registry',
    );
    expect(screen.getByTestId('broken-references')).toHaveTextContent(
      'Broken reference: old queue',
    );
  });
});
