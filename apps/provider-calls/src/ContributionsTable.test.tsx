import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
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
    ...extra,
  }) as any;

describe('ContributionsTable', () => {
  it('tells additional assessments of one offering apart by author', async () => {
    render(
      <Provider store={createTablesStore()}>
        <ModalProvider>
          <QueryClientProvider client={new QueryClient()}>
            <ContributionsTable
              proposal={{ uuid: 'p' } as any}
              step={
                {
                  uuid: 's',
                  status: 'completed',
                  per_requested_offering: true,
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
              rows={[
                row('own', { contributor_full_name: 'Ada Own' }),
                row('first', {
                  is_additional: true,
                  contributor_full_name: 'Bo Further',
                }),
                row('second', {
                  is_additional: true,
                  contributor_full_name: 'Cy Former',
                }),
              ]}
              requestsByOffering={new Map()}
            />
          </QueryClientProvider>
        </ModalProvider>
      </Provider>,
    );
    expect(
      await screen.findAllByText('HPC (additional assessment)'),
    ).toHaveLength(2);
    expect(screen.getByText('Bo Further')).toBeInTheDocument();
    expect(screen.getByText('Cy Former')).toBeInTheDocument();
    expect(screen.queryByText('Ada Own')).not.toBeInTheDocument();
  });
});
