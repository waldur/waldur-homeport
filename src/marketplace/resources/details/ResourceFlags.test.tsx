import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { ResourceFlags } from './ResourceFlags';

const pastEnd = '2020-01-01';

const inGrace = {
  is_in_grace_period: true,
  grace_period_end_date: pastEnd,
  resource_effective_end_date: pastEnd,
};

const expired = {
  is_in_grace_period: false,
  resource_effective_end_date: pastEnd,
};

const endsWithProject = {
  end_date: '2020-06-01',
  resource_effective_end_date: pastEnd,
};

const futureEnd = '2099-01-01';

const renderFlags = (resource) =>
  renderWithProviders(<ResourceFlags resource={resource as any} />);

describe('ResourceFlags', () => {
  it.each([
    ['In grace', inGrace],
    ['Expired', expired],
    ['Ends with project', endsWithProject],
  ])('shows %s while the resource is live', (label, resource) => {
    renderFlags({ state: 'OK', ...resource });

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it.each([
    ['In grace', inGrace, 'Terminated'],
    ['In grace', inGrace, 'Terminating'],
    ['Expired', expired, 'Terminated'],
    ['Expired', expired, 'Terminating'],
    ['Ends with project', endsWithProject, 'Terminated'],
    ['Ends with project', endsWithProject, 'Terminating'],
  ])('hides %s on a resource that is %s', (label, resource, state) => {
    renderFlags({ ...resource, state });

    expect(screen.queryByText(label)).not.toBeInTheDocument();
  });

  it('shows the offering grace window even when the project is not in grace', () => {
    renderFlags({
      state: 'OK',
      is_in_grace_period: true,
      project_is_in_grace_period: false,
      end_date: pastEnd,
      grace_period_end_date: futureEnd,
      resource_effective_end_date: futureEnd,
    });

    expect(screen.getByText('In grace')).toBeInTheDocument();
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
  });

  it('shows Overdue when the resource end date is the termination date', () => {
    renderFlags({
      state: 'OK',
      is_in_grace_period: false,
      end_date: pastEnd,
      resource_effective_end_date: pastEnd,
    });

    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.queryByText('Expired')).not.toBeInTheDocument();
  });

  it('shows Expired alone once an offering grace window has also passed', () => {
    renderFlags({
      state: 'OK',
      is_in_grace_period: false,
      end_date: pastEnd,
      grace_period_end_date: '2020-02-01',
      resource_effective_end_date: '2020-02-01',
    });

    expect(screen.getByText('Expired')).toBeInTheDocument();
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
  });

  it('does not call a grace-disabled offering in grace while its project still is', () => {
    renderFlags({
      state: 'OK',
      is_in_grace_period: false,
      project_is_in_grace_period: true,
      project_effective_end_date: futureEnd,
      resource_effective_end_date: pastEnd,
    });

    expect(screen.queryByText('In grace')).not.toBeInTheDocument();
    expect(screen.getByText('Expired')).toBeInTheDocument();
  });
});
