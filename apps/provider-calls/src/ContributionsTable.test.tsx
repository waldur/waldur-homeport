import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import { proposalProposalsPickAssessment } from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { ModalProvider } from 'waldur-ui';

import { ContributionsTable, recommendedLines } from './ContributionsTable';

const component = (type: string, name: string) => ({
  type,
  name,
  measured_unit: 'hours',
  billing_type: 'limit',
});

const request = (components: ReturnType<typeof component>[]) =>
  ({
    limits: {},
    requested_offering: { uuid: 'offering-1', components },
  }) as any;

describe('recommendedLines', () => {
  it('labels a component found only on a later request of the offering', () => {
    expect(
      recommendedLines(
        [
          request([component('cpu', 'CPU')]),
          request([component('cpu', 'CPU'), component('gpu', 'GPU')]),
        ],
        { cpu: 100, gpu: 7 },
      ),
    ).toEqual(['CPU: 100 hours', 'GPU: 7 hours']);
  });

  it('lists nothing without a recommendation', () => {
    expect(
      recommendedLines([request([component('cpu', 'CPU')])], null),
    ).toEqual([]);
  });
});

const row = (uuid: string, extra = {}) =>
  ({
    uuid,
    is_per_offering: true,
    is_additional: false,
    offering_name: 'HPC',
    offering_uuid: 'hpc',
    requested_offering_uuid: 'requested',
    status: 'submitted',
    outcome: 'accepted',
    stands: true,
    ...extra,
  }) as any;

const renderTable = (rows: any[], step = {}) => {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  render(
    <Provider store={createTablesStore()}>
      <ModalProvider>
        <QueryClientProvider client={client}>
          <ContributionsTable
            proposal={{ uuid: 'p' } as any}
            step={
              {
                uuid: 's',
                status: 'completed',
                per_requested_offering: true,
                ...step,
              } as any
            }
            viewer={{ uuid: 'manager', permissions: [] }}
            refetch={() => undefined}
            query={
              {
                isLoading: false,
                isError: false,
                error: null,
                dataUpdatedAt: 1,
                refetch: vi.fn(),
              } as any
            }
            rows={rows}
            requestsByOffering={new Map()}
          />
        </QueryClientProvider>
      </ModalProvider>
    </Provider>,
  );
  return invalidate;
};

const openMenu = async (index = 0) => {
  const user = userEvent.setup();
  const buttons = await screen.findAllByRole('button', { name: /actions/i });
  await user.click(buttons[index]);
  return user;
};

describe('ContributionsTable', () => {
  it('tells additional assessments of one offering apart by author', async () => {
    renderTable([
      row('own', { contributor_full_name: 'Ada Own' }),
      row('first', {
        is_additional: true,
        contributor_full_name: 'Bo Further',
      }),
      row('second', {
        is_additional: true,
        contributor_full_name: 'Cy Former',
      }),
    ]);
    expect(
      await screen.findAllByText('HPC (additional assessment)'),
    ).toHaveLength(2);
    expect(screen.getByText('Bo Further')).toBeInTheDocument();
    expect(screen.getByText('Cy Former')).toBeInTheDocument();
    expect(screen.queryByText('Ada Own')).not.toBeInTheDocument();
  });

  it('asks for the pick and sends the one picked', async () => {
    vi.mocked(proposalProposalsPickAssessment).mockResolvedValue({
      data: {},
    } as any);
    const invalidate = renderTable(
      [
        row('own', { can_pick: true }),
        row('extra', { can_pick: true, is_additional: true, stands: false }),
      ],
      { status: 'active' },
    );
    expect(
      await screen.findByText('Pick the assessment that stands'),
    ).toBeInTheDocument();
    const user = await openMenu(1);
    await user.click(await screen.findByText('Pick this assessment'));
    // The confirmation is mocked: it is given at once.
    await vi.waitFor(() =>
      expect(proposalProposalsPickAssessment).toHaveBeenCalledWith({
        path: { uuid: 'p' },
        body: { contribution_uuid: 'extra' },
      }),
    );
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled());
  });

  it('marks the one picked and the one passed over', async () => {
    renderTable([
      row('own', { stands: false }),
      row('extra', { is_additional: true, is_picked: true }),
    ]);
    expect(await screen.findByText('Picked')).toBeInTheDocument();
    expect(screen.getByText('Not picked')).toBeInTheDocument();
    expect(
      screen.queryByText('Pick the assessment that stands'),
    ).not.toBeInTheDocument();
  });
});
