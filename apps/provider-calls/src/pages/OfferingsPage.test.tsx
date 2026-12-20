import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalPublicCallsOfferingRequestChecklistRetrieve,
  proposalRequestedOfferingsList,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { ModalProvider } from 'waldur-ui';

import { OfferingsPage } from './OfferingsPage';

const listMock = vi.mocked(proposalRequestedOfferingsList);
const questionsMock = vi.mocked(
  proposalPublicCallsOfferingRequestChecklistRetrieve,
);

const row = (overrides = {}) => ({
  uuid: 'ro-1',
  offering_uuid: 'offering-1',
  offering_name: 'Booster partition',
  call_uuid: 'call-1',
  call_name: 'Regular Access',
  call_state: 'active',
  state: 'accepted',
  rounds: [],
  plan_details: { name: 'Node hours' },
  request_checklist: 'checklist-1',
  request_checklist_name: 'Partition questions',
  proposals_count: 4,
  components: [{ type: 'node_hours', name: 'Node hours', measured_unit: 'h' }],
  component_rules: [
    {
      uuid: 'rule-1',
      component_type: 'node_hours',
      min_per_proposal: 100,
      max_per_proposal: 5000,
      default_amount: null,
      is_fixed: false,
    },
  ],
  pools: [],
  ...overrides,
});

const respond = (rows) =>
  listMock.mockResolvedValue({
    data: rows,
    response: {
      headers: new Headers({
        'content-type': 'application/json',
        'x-result-count': String(rows.length),
      }),
    },
  } as any);

const lastQuery = () => listMock.mock.calls.at(-1)[0].query as any;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    <Provider store={createTablesStore()}>
      <ModalProvider>{children}</ModalProvider>
    </Provider>
  </QueryClientProvider>
);

const renderPage = () =>
  render(<OfferingsPage provider={{ uuid: 'provider-1' } as any} />, {
    wrapper,
  });

describe('OfferingsPage', () => {
  beforeEach(() => {
    listMock.mockReset();
    questionsMock.mockReset();
    questionsMock.mockResolvedValue({
      data: {
        checklist: { uuid: 'checklist-1' },
        completion: null,
        questions: [
          { uuid: 'q1', description: 'Which partition?', required: true },
          { uuid: 'q2', description: 'Job size', required: false },
        ],
      },
    } as any);
  });

  it('lists the provider’s accepted offerings of open calls, by offering', async () => {
    respond([row()]);
    renderPage();
    expect(await screen.findByText('Booster partition')).toBeTruthy();
    expect(lastQuery()).toMatchObject({
      provider_uuid: 'provider-1',
      state: ['accepted'],
      call_state: ['draft', 'active'],
      o: 'offering__name,call__name',
    });
  });

  it('says an unrestricted offering is open to all rounds, and names the rounds of a restricted one', async () => {
    respond([
      row(),
      row({
        uuid: 'ro-2',
        call_name: 'AI for Science',
        rounds: [{ uuid: 'r1', name: '2027A', start_time: '2027-01-01' }],
      }),
    ]);
    renderPage();
    expect(await screen.findByText('All rounds')).toBeTruthy();
    expect(screen.getByText('2027A')).toBeTruthy();
  });

  it('shows what the call asks of the offering, with its request questions, when expanded', async () => {
    respond([row()]);
    renderPage();
    await screen.findByText('Booster partition');
    await userEvent.click(
      screen.getByRole('button', { name: 'Expand all rows' }),
    );
    expect(await screen.findByText('Which partition?')).toBeTruthy();
    expect(screen.getByText('5,000 h')).toBeTruthy();
    expect(screen.getByText('Every round of the call.')).toBeTruthy();
    expect(questionsMock.mock.calls[0][0]).toMatchObject({
      path: { uuid: 'call-1', obj_uuid: 'ro-1' },
    });
  });

  it('lists a component’s call-wide budget and its per-round budget as separate rows', async () => {
    const consoleError = vi.spyOn(console, 'error');
    respond([
      row({
        pools: [
          {
            component_type: 'node_hours',
            round_name: null,
            offered_total: 9000,
          },
          {
            component_type: 'node_hours',
            round_name: 'Spring cut-off',
            offered_total: 4000,
          },
        ],
      }),
    ]);
    renderPage();
    await screen.findByText('Booster partition');
    await userEvent.click(
      screen.getByRole('button', { name: 'Expand all rows' }),
    );
    expect(await screen.findByText('Spring cut-off')).toBeTruthy();
    expect(screen.getByText('9,000 h')).toBeTruthy();
    expect(screen.getByText('4,000 h')).toBeTruthy();
    expect(
      consoleError.mock.calls.some((args) =>
        String(args[0]).includes('same key'),
      ),
    ).toBe(false);
    consoleError.mockRestore();
  });

  it('does not ask a draft call for its questions', async () => {
    respond([row({ call_state: 'draft' })]);
    renderPage();
    await screen.findByText('Booster partition');
    await userEvent.click(
      screen.getByRole('button', { name: 'Expand all rows' }),
    );
    expect(
      await screen.findByText(
        /Its questions are shown once the call is active/,
      ),
    ).toBeTruthy();
    expect(questionsMock).not.toHaveBeenCalled();
  });
});
