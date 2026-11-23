import { screen } from '@testing-library/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemsAnalysisRetrieve,
  infosystemsEstimate,
  infosystemsRetrieve,
} from 'waldur-js-client';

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
  infosystem_current_monthly: '40.00',
  lines: [],
  one_off_lines: [],
  not_estimated: [],
};

describe('InfosystemDashboard cost card', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: 'infosystem.dashboard' },
      params: { infosystem_uuid: 'is-1' },
    } as any);
    vi.mocked(infosystemsRetrieve).mockResolvedValue({
      data: INFOSYSTEM,
    } as any);
    vi.mocked(infosystemsAnalysisRetrieve).mockResolvedValue({
      data: ANALYSIS,
    } as any);
  });

  it('shows the current monthly cost', async () => {
    vi.mocked(infosystemsEstimate).mockResolvedValue({
      data: ESTIMATE,
    } as any);
    renderWithProviders(<InfosystemDashboard />);
    expect(
      await screen.findByText(/Current monthly cost: .*40/),
    ).toBeInTheDocument();
  });

  it('says the cost is not shown when resources are in other projects', async () => {
    vi.mocked(infosystemsEstimate).mockResolvedValue({
      data: { ...ESTIMATE, infosystem_current_monthly: null },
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
    vi.mocked(infosystemsEstimate).mockResolvedValue({
      data: ESTIMATE,
    } as any);
    vi.mocked(infosystemsAnalysisRetrieve).mockResolvedValue({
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
    vi.mocked(infosystemsEstimate).mockRejectedValue({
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
    expect(infosystemsEstimate).toHaveBeenCalledTimes(1);
  });

  it('offers to discover components while there are none', async () => {
    vi.mocked(infosystemsEstimate).mockResolvedValue({
      data: ESTIMATE,
    } as any);
    vi.mocked(infosystemsAnalysisRetrieve).mockResolvedValue({
      data: { ...ANALYSIS, components: [] },
    } as any);
    renderWithProviders(<InfosystemDashboard />);
    expect(await screen.findByText('No components yet')).toBeInTheDocument();
    expect(screen.queryByText(/^Live bindings/)).not.toBeInTheDocument();
  });
});
