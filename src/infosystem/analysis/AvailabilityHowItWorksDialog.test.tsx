import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { AvailabilityHowItWorksDialog } from './AvailabilityHowItWorksDialog';
import {
  LAB_ANALYSIS,
  LAB_AVAILABILITY,
  PRE_SITE_AVAILABILITY,
} from './fixtures/labAvailability';

const renderDialog = (analysis: any = LAB_ANALYSIS) =>
  renderWithProviders(<AvailabilityHowItWorksDialog resolve={{ analysis }} />);

describe('AvailabilityHowItWorksDialog', () => {
  it('works out the lab: each component, the path and the downtime', async () => {
    renderDialog();
    expect(
      await screen.findByText('How availability is calculated'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('component-lines')).toHaveTextContent(
      [
        'P(is-web) = 1 − (1 − 0.999)² = 0.999999',
        'P(is-app) = 1 − (1 − 0.999)² = 0.999999',
        'P(is-db) = 0.999',
      ].join(' '),
    );
    expect(screen.getByTestId('site-factor-lines')).toHaveTextContent(
      's(lab-cloud) = 0.9995',
    );
    expect(screen.getByTestId('path-lines')).toHaveTextContent(
      'A = s(lab-cloud) × P(is-web) × P(is-app) × P(is-db) = 0.9995 × 0.999999 × 0.999999 × 0.999 = 0.99850',
    );
    expect(screen.getByText('Why the site counts once')).toBeInTheDocument();
    expect(screen.getByTestId('service-path')).toHaveTextContent(
      'is-web (entry point)is-appis-db',
    );
    expect(
      screen.getByText('Entry points, derived: is-web'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('promise-lines')).toHaveTextContent('VM: 99.90%');
    expect(screen.getByTestId('site-lines')).toHaveTextContent(
      'site lab-cloud: 99.95%',
    );
    expect(screen.getByTestId('downtime-lines')).toHaveTextContent(
      '(1 − 0.99850) × 525,600 = 789 min ≈ 13 h 9 m',
    );
    expect(screen.getByText('Misses 99.90%')).toBeInTheDocument();
  });

  it('notes an approximation and the limiting site', async () => {
    renderDialog({
      ...LAB_ANALYSIS,
      availability: {
        ...LAB_AVAILABILITY,
        method: 'approximate',
        limiting_site: 'lab-cloud',
      },
    });
    expect(
      await screen.findByText(/With more than 12 sites/),
    ).toBeInTheDocument();
    expect(
      screen.getByText('limited by the site lab-cloud'),
    ).toBeInTheDocument();
  });

  it('still works out a backend without site factors', async () => {
    renderDialog({ ...LAB_ANALYSIS, availability: PRE_SITE_AVAILABILITY });
    expect(await screen.findByTestId('component-lines')).toHaveTextContent(
      'is-web = 0.9995 × (1 − (1 − 0.999)²) = 0.99950',
    );
    expect(screen.getByTestId('path-lines')).toHaveTextContent(
      'A = A(is-web) × A(is-app) × A(is-db) = 0.99950 × 0.99950 × 0.99850 = 0.99750',
    );
    expect(screen.queryByText('Why the site counts once')).toBeNull();
  });

  it('lists what does not count, with the operator access figure', async () => {
    renderDialog();
    expect(await screen.findByTestId('excluded-list')).toHaveTextContent(
      'is-bastion: Operator access, counted on its own (99.85%)',
    );
    expect(screen.getByTestId('spof-list')).toHaveTextContent(
      'is-db: single copy',
    );
    expect(
      screen.getByText(
        'Every component on the path is in one site: lab-cloud.',
      ),
    ).toBeInTheDocument();
  });

  it('links a missing promise to where it is set', async () => {
    renderDialog({
      ...LAB_ANALYSIS,
      availability: {
        ...LAB_AVAILABILITY,
        status: 'partial',
        missing_promises: [
          {
            offering: 'Block storage',
            components: ['is-db'],
            offering_uuid: 'o-1',
            customer_uuid: 'c-1',
          },
          { offering: 'Backup', components: [] },
        ],
      },
    });
    expect(
      await screen.findByText('These offerings promise nothing yet:'),
    ).toBeInTheDocument();
    expect(screen.getByText('Block storage')).toBeInTheDocument();
    expect(screen.getByText(/used by is-db/)).toBeInTheDocument();
    expect(screen.getByText('Backup')).toBeInTheDocument();
  });

  it('explains the older analysis, which calculates nothing', async () => {
    renderDialog({
      ...LAB_ANALYSIS,
      single_points_of_failure: ['is-db'],
      availability: { status: 'unknown', reason: '', missing_promises: ['VM'] },
    });
    expect(await screen.findByText('Not calculated yet')).toBeInTheDocument();
    expect(screen.getByText('VM')).toBeInTheDocument();
  });
});
