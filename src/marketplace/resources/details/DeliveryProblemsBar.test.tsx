import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { DeliveryProblemsBar } from './DeliveryProblemsBar';

const REASON =
  'Paused since 2026-11-18, but the site agent reports QoS normal, expected paused (last sync 2026-12-16).';

describe('DeliveryProblemsBar', () => {
  it('states each problem with its reason', () => {
    renderWithProviders(
      <DeliveryProblemsBar
        resource={
          {
            delivery_problems: [
              { problem: 'flags_not_applied', reason: REASON },
              {
                problem: 'never_confirmed',
                reason: 'Last synced on 2026-03-02.',
              },
            ],
          } as any
        }
      />,
    );

    expect(screen.getByText('Not applied on the backend')).toBeInTheDocument();
    expect(screen.getByText(REASON)).toBeInTheDocument();
    expect(
      screen.getByText('Not confirmed by the site agent'),
    ).toBeInTheDocument();
  });

  it.each([[null], [undefined], [[]]])(
    'renders nothing for %s',
    (deliveryProblems) => {
      const { container } = renderWithProviders(
        <DeliveryProblemsBar
          resource={{ delivery_problems: deliveryProblems } as any}
        />,
      );
      expect(container).toBeEmptyDOMElement();
    },
  );
});
