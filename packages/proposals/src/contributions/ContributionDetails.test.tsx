import '@testing-library/jest-dom';
import { renderWithProviders } from '@/test/harness';
import { screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';
import { createTablesStore } from 'waldur-table';

import { ContributionDetails } from './ContributionDetails';

const step = { contribution_outcomes: ['accepted', 'rejected'] } as any;

const contribution = (extra = {}) =>
  ({
    uuid: 'c',
    status: 'pending',
    is_per_offering: true,
    offering_name: 'HPC',
    requested_offering_uuid: 'ro',
    ...extra,
  }) as any;

const requested = [
  {
    limits: { cpu: 100 },
    requested_offering: {
      uuid: 'ro',
      components: [
        {
          type: 'cpu',
          name: 'CPU',
          measured_unit: 'hours',
          billing_type: 'limit',
          limit_period: 'month',
        },
      ],
    },
  },
] as any;

const reopening = { is_being_revised: true, message: 'Add the memory' };

describe('ContributionDetails', () => {
  it('lists what is requested, and tells whoever fills it what to do', () => {
    renderWithProviders(
      <ContributionDetails
        step={step}
        contribution={contribution()}
        requested={requested}
        fillable
      />,
    );
    expect(screen.getByTestId('contribution-requested')).toHaveTextContent(
      '100 hours',
    );
    const guidance = screen.getByTestId('contribution-guidance');
    expect(guidance).toHaveTextContent(
      'Assess whether this proposal can be served by HPC.',
    );
    expect(within(guidance).getByText('Submit one of:')).toBeInTheDocument();
  });

  it('sets the recommendation beside the request, with its period', async () => {
    renderWithProviders(
      <Provider store={createTablesStore()}>
        <ContributionDetails
          step={step}
          contribution={contribution({ recommended_limits: { cpu: 60 } })}
          requested={requested}
          fillable={false}
        />
      </Provider>,
    );
    expect(screen.getByTestId('contribution-recommended')).toBeInTheDocument();
    expect(await screen.findByText('60 hours per month')).toBeInTheDocument();
    expect(
      screen.queryByTestId('contribution-requested'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('contribution-guidance'),
    ).not.toBeInTheDocument();
  });

  it('shows what an extension asks in place of the request', () => {
    renderWithProviders(
      <ContributionDetails
        step={step}
        contribution={contribution()}
        requested={requested}
        asked="Asked of the extension"
        fillable={false}
      />,
    );
    expect(screen.getByText('Asked of the extension')).toBeInTheDocument();
    expect(
      screen.queryByTestId('contribution-requested'),
    ).not.toBeInTheDocument();
  });

  it('asks its author for the changes, and tells others it is being revised', () => {
    const { unmount } = renderWithProviders(
      <ContributionDetails
        step={step}
        contribution={contribution({ reopening })}
        fillable
      />,
    );
    expect(screen.getByText('Changes requested')).toBeInTheDocument();
    unmount();
    renderWithProviders(
      <ContributionDetails
        step={step}
        contribution={contribution({ reopening })}
        fillable={false}
      />,
    );
    expect(screen.getByText('Being revised')).toBeInTheDocument();
  });
});
