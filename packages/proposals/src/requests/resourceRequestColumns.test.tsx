import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RequestPresentationProvider } from './requestPresentation';
import { resourceRequestColumns } from './resourceRequestColumns';

const row = {
  requested_offering: {
    offering_name: 'HPC',
    options: {
      order: ['qos', 'partition'],
      options: {
        qos: { type: 'select_string', label: 'QoS', required: true },
        partition: { type: 'select_string', label: 'Partition' },
      },
    },
  },
  attributes: { partition: 'cpu' },
} as any;

const renderOfferingCell = (options = {}) => {
  const Cell = resourceRequestColumns(options)[0].render as any;
  render(<Cell row={row} />);
};

describe('resourceRequestColumns offering cell', () => {
  it('shows the options the request answers', () => {
    renderOfferingCell();
    expect(screen.getByText('HPC')).toBeInTheDocument();
    expect(screen.getByText('Partition: cpu')).toBeInTheDocument();
  });

  // waldur/waldur-homeport#129 on GitHub: the applicant is told what blocks
  // the proposal, where they can still fix it.
  it('names a missing required option where the request can be edited', () => {
    renderOfferingCell({ showMissingOptions: true });
    expect(screen.getByText('Missing: QoS')).toBeInTheDocument();
  });

  // A reviewer or call manager reading a submitted proposal cannot.
  it('keeps the hint out of read-only listings', () => {
    renderOfferingCell();
    expect(screen.queryByText(/Missing:/)).not.toBeInTheDocument();
  });
});

describe('resourceRequestColumns prices', () => {
  const titles = (options = {}) =>
    resourceRequestColumns(options).map((column) => column.title);

  it('leaves the cost columns out where prices are hidden', () => {
    expect(titles()).toEqual([
      'Offering',
      'Recurring',
      'Subscription',
      'Period',
      'Purchase order',
    ]);
    expect(titles({ pricesConcealed: true })).toEqual([
      'Offering',
      'Period',
      'Purchase order',
    ]);
  });

  it('shows an amount of money in the currency of the deployment', () => {
    const Cell = resourceRequestColumns()[0].render as any;
    render(
      <RequestPresentationProvider
        value={{
          currency: 'EUR',
          pricesConcealed: false,
          callVocabulary: true,
        }}
      >
        <Cell
          row={{
            requested_offering: {
              offering_name: 'HPC',
              options: {
                order: ['budget'],
                options: { budget: { type: 'money', label: 'Budget' } },
              },
            },
            attributes: { budget: 25 },
          }}
        />
      </RequestPresentationProvider>,
    );
    expect(screen.getByText(/Budget: .*€/)).toBeInTheDocument();
  });
});
