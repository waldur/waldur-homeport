import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import {
  getGracePeriodPauseReason,
  getNonPolicyReason,
  ResourceFlags,
} from './ResourceFlags';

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

describe('getGracePeriodPauseReason', () => {
  const reason = (entry, overrides = {}, field = 'paused') =>
    getGracePeriodPauseReason(
      {
        ...inGrace,
        attributes: { _policy_attribution: { [field]: entry } },
        ...overrides,
      } as any,
      field,
    );
  const slurm = { policy_class: 'SlurmPeriodicUsagePolicy' };

  it.each([
    ['the grace period recorded itself', { source: 'grace_period' }],
    ['nobody recorded the pause', undefined],
    ['a policy only recorded its lift', { ...slurm, action: 'reset_pausing' }],
  ])('names the grace period when %s', (_, entry) => {
    expect(reason(entry)).toMatch(/is in its grace period, which ends on/);
  });

  it.each([
    ['staff set it', { source: 'staff' }],
    [
      'a policy holds it',
      { ...slurm, action: 'request_slurm_resource_pausing' },
    ],
  ])('names nothing when %s', (_, entry) => {
    expect(reason(entry)).toBeNull();
  });

  it('names nothing outside the grace period or for another flag', () => {
    expect(reason(undefined, { is_in_grace_period: false })).toBeNull();
    expect(reason(undefined, {}, 'downscaled')).toBeNull();
  });

  it('names the grace period to a reader the attributes are withheld from', () => {
    expect(reason(undefined, { attributes: undefined })).toMatch(
      /in its grace period/,
    );
    expect(
      reason(undefined, { attributes: undefined, is_in_grace_period: false }),
    ).toBeNull();
  });

  it('gives way to the usage limit, and to staff, as the reason', () => {
    const staffPause = {
      ...inGrace,
      attributes: { _policy_attribution: { paused: { source: 'staff' } } },
    } as any;
    expect(getNonPolicyReason(staffPause, 'paused')).toBe('Manually set');
    expect(
      getNonPolicyReason(
        { ...staffPause, usage_limit_restriction: 'paused' },
        'paused',
      ),
    ).toMatch(/usage reached the limit/);
  });

  it('is the tooltip of the Paused badge', async () => {
    renderFlags({
      ...inGrace,
      state: 'OK',
      paused: true,
      offering_plugin_options: { supports_pausing: true },
      attributes: {
        _policy_attribution: { paused: { source: 'grace_period' } },
      },
    });

    await userEvent.hover(screen.getByText('Paused'));

    expect(
      (await screen.findAllByText(/is in its grace period, which ends on/))[0],
    ).toBeInTheDocument();
  });

  it('names an organization usage policy that holds the pause', async () => {
    renderFlags({
      state: 'OK',
      paused: true,
      offering_plugin_options: { supports_pausing: true },
      attributes: {
        _policy_attribution: {
          paused: {
            policy_class: 'CustomerComponentUsagePolicy',
            action: 'request_pausing',
          },
        },
      },
    });

    await userEvent.hover(screen.getByText('Paused'));

    expect(
      (await screen.findAllByText('Organization usage policy'))[0],
    ).toBeInTheDocument();
  });
});
