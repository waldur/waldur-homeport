import { screen } from '@testing-library/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemEnvironmentsAnalysisRetrieve,
  infosystemEnvironmentsEstimate,
  infosystemEnvironmentsRetrieve,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';

import { InfosystemDashboard } from './InfosystemDashboard';

vi.mock('waldur-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('waldur-ui')>()),
  // The cards as plain text, without the router links they carry.
  StatCardGrid: ({ stats }) => (
    <ul>
      {stats.map((stat) => (
        <li key={stat.label}>
          {stat.label}: {stat.value} — {stat.footer}
        </li>
      ))}
    </ul>
  ),
}));

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'e-Tax',
  customer: 'org-1',
  customer_name: 'Tax Board',
  components_count: 3,
};

const ALL_MODULES = {
  enabled: true,
  resilience: true,
  cost_estimation: true,
  disaster_recovery: true,
};

const ANALYSIS = {
  components: [{ name: 'web', kind: 'bound', details_hidden: false, count: 1 }],
  sites: [],
  components_without_site: [],
  single_points_of_failure: [],
  availability: { status: 'unknown', missing_promises: [], reason: '' },
};

const ESTIMATE = {
  year: 2026,
  month: 11,
  monthly: null,
  yearly: null,
  one_off: '0.00',
  environment_current_monthly: '40.00',
  lines: [],
  one_off_lines: [],
  not_estimated: [],
};

describe('InfosystemDashboard cost card', () => {
  const features = ENV.FEATURES;
  afterEach(() => {
    ENV.FEATURES = features;
  });

  beforeEach(() => {
    ENV.FEATURES = { infosystem: ALL_MODULES } as any;
    vi.clearAllMocks();
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: 'infosystem.dashboard' },
      params: { infosystem_uuid: 'is-1' },
    } as any);
    vi.mocked(infosystemEnvironmentsRetrieve).mockResolvedValue({
      data: INFOSYSTEM,
    } as any);
    vi.mocked(infosystemEnvironmentsAnalysisRetrieve).mockResolvedValue({
      data: ANALYSIS,
    } as any);
  });

  it('shows the current monthly cost', async () => {
    vi.mocked(infosystemEnvironmentsEstimate).mockResolvedValue({
      data: ESTIMATE,
    } as any);
    renderWithProviders(<InfosystemDashboard />);
    expect(
      await screen.findByText(/Current monthly cost: .*40/),
    ).toBeInTheDocument();
  });

  it('says the cost is not shown when resources are in other projects', async () => {
    vi.mocked(infosystemEnvironmentsEstimate).mockResolvedValue({
      data: { ...ESTIMATE, environment_current_monthly: null },
    } as any);
    renderWithProviders(<InfosystemDashboard />);
    expect(
      await screen.findByText(/Current monthly cost: Not shown/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/in projects you have no role in/),
    ).toBeInTheDocument();
  });

  it('counts only what the narrowed analysis shows', async () => {
    vi.mocked(infosystemEnvironmentsEstimate).mockResolvedValue({
      data: ESTIMATE,
    } as any);
    vi.mocked(infosystemEnvironmentsAnalysisRetrieve).mockResolvedValue({
      data: {
        ...ANALYSIS,
        components: [
          { name: 'web', kind: 'bound', details_hidden: false, count: 2 },
          { name: 'db', kind: 'bound', details_hidden: true, count: null },
        ],
        sites: ['EE02'],
        single_points_of_failure: [],
      },
    } as any);
    renderWithProviders(<InfosystemDashboard />);
    expect(await screen.findByText(/^Live bindings: 2 /)).toBeInTheDocument();
    // The site is a chip now, an element inside the card's footer.
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === 'LI' &&
          element.textContent === 'Sites spanned: 1 — EE02',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /^Components: 2 — 2 bound Components connected to resources outside your projects are not counted\.$/,
      ),
    ).toBeInTheDocument();
  });

  it('hides the cost card when the estimate is refused', async () => {
    vi.mocked(infosystemEnvironmentsEstimate).mockRejectedValue({
      status: 403,
      detail: 'The organization does not show billing in its projects.',
    });
    renderWithProviders(<InfosystemDashboard />);
    expect(await screen.findByText(/^Components:/)).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(
        screen.queryByText(/Current monthly cost/),
      ).not.toBeInTheDocument(),
    );
    // A refusal is final: no retries.
    expect(infosystemEnvironmentsEstimate).toHaveBeenCalledTimes(1);
  });

  it('offers to discover components while there are none', async () => {
    vi.mocked(infosystemEnvironmentsEstimate).mockResolvedValue({
      data: ESTIMATE,
    } as any);
    vi.mocked(infosystemEnvironmentsAnalysisRetrieve).mockResolvedValue({
      data: { ...ANALYSIS, components: [] },
    } as any);
    renderWithProviders(<InfosystemDashboard />);
    expect(await screen.findByText('No components yet')).toBeInTheDocument();
    expect(screen.queryByText(/^Live bindings/)).not.toBeInTheDocument();
  });

  it('shows no cost card and asks for no estimate while estimation is off', async () => {
    ENV.FEATURES = {
      infosystem: { ...ALL_MODULES, cost_estimation: false },
    } as any;
    renderWithProviders(<InfosystemDashboard />);
    expect(await screen.findByText(/^Live bindings:/)).toBeInTheDocument();
    expect(screen.queryByText(/Current monthly cost/)).not.toBeInTheDocument();
    expect(infosystemEnvironmentsEstimate).not.toHaveBeenCalled();
  });

  it('shows no cost card while prices are concealed', async () => {
    ENV.FEATURES = {
      infosystem: ALL_MODULES,
      marketplace: { conceal_prices: true },
    } as any;
    renderWithProviders(<InfosystemDashboard />);
    expect(await screen.findByText(/^Live bindings:/)).toBeInTheDocument();
    expect(screen.queryByText(/Current monthly cost/)).not.toBeInTheDocument();
    expect(infosystemEnvironmentsEstimate).not.toHaveBeenCalled();
  });

  it('counts the components from the infosystem while resilience is off', async () => {
    ENV.FEATURES = {
      infosystem: { ...ALL_MODULES, resilience: false },
    } as any;
    vi.mocked(infosystemEnvironmentsEstimate).mockResolvedValue({
      data: ESTIMATE,
    } as any);
    renderWithProviders(<InfosystemDashboard />);
    expect(await screen.findByText(/^Components: 3 /)).toBeInTheDocument();
    expect(screen.queryByText(/^Live bindings/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Sites spanned/)).not.toBeInTheDocument();
    expect(infosystemEnvironmentsAnalysisRetrieve).not.toHaveBeenCalled();
  });
});
