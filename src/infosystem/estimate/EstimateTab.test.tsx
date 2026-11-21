import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemBindingsList,
  infosystemComponentsList,
  infosystemsEstimate,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { EstimateTab } from './EstimateTab';

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'e-Tax',
  customer: 'org-1',
  customer_name: 'Tax Board',
} as any;

const total = (current: string, changed: string) => ({
  current,
  changed,
  difference: String(Number(changed) - Number(current)),
});

const LINE = {
  resource_uuid: 'r1',
  resource_name: 'etax-db',
  component_type: 'ram',
  billing_type: 'limit',
  unit: 'GB',
  is_discount: false,
  current: '10.00',
  changed: '20.00',
  difference: '10.00',
};

const ORGANIZATION_ESTIMATE = {
  year: 2026,
  month: 11,
  monthly: total('100.00', '110.00'),
  yearly: total('1200.00', '1320.00'),
  one_off: '0.00',
  infosystem_current_monthly: '40.00',
  lines: [LINE],
  one_off_lines: [],
  not_estimated: [],
};

// A project member: no organization totals, and the infosystem's cost is
// unknown to them while some of its resources are in other projects.
const PROJECT_ESTIMATE = {
  ...ORGANIZATION_ESTIMATE,
  monthly: null,
  yearly: null,
  infosystem_current_monthly: null,
};

const refuse = (detail: string) => ({ status: 403, detail });

describe('EstimateTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(infosystemBindingsList).mockResolvedValue({ data: [] } as any);
    vi.mocked(infosystemComponentsList).mockResolvedValue({ data: [] } as any);
  });

  it.each([
    'Prices are not shown in this portal.',
    'The organization does not show billing in its projects.',
  ])('shows the refusal "%s" instead of the scenario', async (reason) => {
    vi.mocked(infosystemsEstimate).mockRejectedValue(refuse(reason));
    renderWithProviders(<EstimateTab infosystem={INFOSYSTEM} />);
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.queryByText('Scenario')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /estimate/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/unable to/i)).not.toBeInTheDocument();
  });

  it('prices the scenario with the organization totals', async () => {
    vi.mocked(infosystemsEstimate).mockResolvedValue({
      data: ORGANIZATION_ESTIMATE,
    } as any);
    renderWithProviders(<EstimateTab infosystem={INFOSYSTEM} />);
    await userEvent.click(
      await screen.findByRole('button', { name: /estimate/i }),
    );
    expect(await screen.findByText('Monthly')).toBeInTheDocument();
    expect(screen.getByText('Yearly')).toBeInTheDocument();
    expect(screen.getByText('Infosystem now')).toBeInTheDocument();
    expect(
      screen.getByText(/Totals cover the whole organization/),
    ).toBeInTheDocument();
  });

  it('leaves the totals out for a project member, saying what the lines cover', async () => {
    vi.mocked(infosystemsEstimate).mockResolvedValue({
      data: PROJECT_ESTIMATE,
    } as any);
    renderWithProviders(<EstimateTab infosystem={INFOSYSTEM} />);
    await userEvent.click(
      await screen.findByRole('button', { name: /estimate/i }),
    );
    expect(
      await screen.findByText(
        /Totals cover only the resources in your projects/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Monthly')).not.toBeInTheDocument();
    expect(screen.queryByText('Yearly')).not.toBeInTheDocument();
    expect(screen.queryByText('Infosystem now')).not.toBeInTheDocument();
    expect(screen.getByText('One-off')).toBeInTheDocument();
    expect(screen.getByText('etax-db')).toBeInTheDocument();
  });

  it('reports a change outside the user projects next to the changes', async () => {
    vi.mocked(infosystemsEstimate)
      .mockResolvedValueOnce({ data: PROJECT_ESTIMATE } as any)
      .mockRejectedValueOnce({
        status: 400,
        changes: ['The resource is not in one of your projects.'],
      });
    renderWithProviders(<EstimateTab infosystem={INFOSYSTEM} />);
    await userEvent.click(
      await screen.findByRole('button', { name: /estimate/i }),
    );
    expect(
      await screen.findByText('Unable to estimate the scenario.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('The resource is not in one of your projects.'),
    ).toBeInTheDocument();
  });
});
