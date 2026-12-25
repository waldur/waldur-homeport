import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DateTime } from 'luxon';
import { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceProviderResourcesList,
  marketplacePublicOfferingsRetrieve,
  proposalRequestedOfferingsList,
  proposalRequestedOfferingsTeamSlotsList,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { ModalProvider } from 'waldur-ui';

import {
  AllocationsPage,
  getAllocationsQuery,
  getPostAwardSlots,
} from './AllocationsPage';

const resourcesMock = vi.mocked(marketplaceProviderResourcesList);
const slotsMock = vi.mocked(proposalRequestedOfferingsTeamSlotsList);
const requestsMock = vi.mocked(proposalRequestedOfferingsList);
const offeringMock = vi.mocked(marketplacePublicOfferingsRetrieve);

const resource = ({ award = {}, ...overrides }: any = {}) => ({
  uuid: 'resource-1',
  name: 'folding-hpc',
  state: 'OK',
  offering_uuid: 'offering-1',
  offering_name: 'HPC cluster',
  project_start_date: '2026-01-05',
  resource_effective_end_date: '2099-03-31',
  award: {
    proposal_uuid: 'proposal-1',
    proposal_name: 'Protein folding',
    call_uuid: 'call-1',
    call_name: 'Spring call',
    round_name: 'Round 1',
    requested_offering_uuid: 'requested-1',
    awarded_limits: { cpu: 500 },
    requested_limits: { cpu: 1000 },
    can_read: true,
    open_run_phase: null,
    ...award,
  },
  ...overrides,
});

const slot = (overrides = {}): any => ({
  uuid: 'slot-1',
  proposal_uuid: 'proposal-1',
  requested_offering_uuid: 'requested-1',
  step_name: 'Extension feasibility',
  phase: 'extension',
  due_at: null,
  overdue: false,
  ...overrides,
});

const list = (rows): any => ({
  data: rows,
  response: {
    headers: new Headers({
      'content-type': 'application/json',
      'x-result-count': String(rows.length),
    }),
  },
});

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
  render(<AllocationsPage provider={{ uuid: 'provider-1' } as any} />, {
    wrapper,
  });

const lastQuery = () => resourcesMock.mock.calls.at(-1)[0].query as any;

describe('Awarded allocations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resourcesMock.mockResolvedValue(list([resource()]));
    slotsMock.mockResolvedValue({ data: [] } as any);
    requestsMock.mockResolvedValue(
      list([
        {
          uuid: 'requested-1',
          call_uuid: 'call-1',
          call_name: 'Spring call',
          offering_uuid: 'offering-1',
          offering_name: 'HPC cluster',
        },
      ]),
    );
    offeringMock.mockResolvedValue({
      data: {
        components: [{ type: 'cpu', name: 'CPU', measured_unit: 'hours' }],
      },
    } as any);
  });

  it('lists what the provider delivers for awards', async () => {
    renderPage();
    expect(await screen.findByText('Protein folding')).toBeTruthy();
    expect(screen.getByText('Spring call')).toBeTruthy();
    expect(screen.getByText('Round 1')).toBeTruthy();
    expect(
      await screen.findByText(/500 hours awarded of 1,?000 hours requested/),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'folding-hpc' }).getAttribute('href'),
    ).toContain('/providers/provider-1/resource-details/resource-1');
    expect(lastQuery()).toMatchObject({
      provider_uuid: 'provider-1',
      from_award: true,
    });
  });

  it('links an open assessment of the team to its task', async () => {
    slotsMock.mockResolvedValue({ data: [slot()] } as any);
    renderPage();
    const link = await screen.findByRole('link', {
      name: 'Extension feasibility',
    });
    expect(link.getAttribute('href')).toMatch(
      /proposals\/proposal-1\/.*#team-work$/,
    );
  });

  it('names the task without a link to who may not open the proposal', async () => {
    slotsMock.mockResolvedValue({ data: [slot()] } as any);
    resourcesMock.mockResolvedValue(
      list([resource({ award: { can_read: false } })]),
    );
    renderPage();
    expect(await screen.findByText('Extension feasibility')).toBeTruthy();
    expect(
      screen.queryByRole('link', { name: 'Extension feasibility' }),
    ).toBeNull();
  });

  it('says a final report is open while it is with somebody else', async () => {
    resourcesMock.mockResolvedValue(
      list([resource({ award: { open_run_phase: 'closing' } })]),
    );
    renderPage();
    expect(await screen.findByText('Final report open')).toBeTruthy();
  });

  it('explains a resource held until its project starts', async () => {
    resourcesMock.mockResolvedValue(
      list([resource({ state: 'Creating', project_start_date: '2099-01-01' })]),
    );
    renderPage();
    expect(
      await screen.findByText(/Waits for the project to start on/),
    ).toBeTruthy();
  });

  it('filters by call from the filter menu', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Protein folding');
    // jsdom has no width, so the table draws its phone layout: the filters
    // are in the toolbar's menu and open in a sheet.
    await user.click(screen.getAllByRole('button', { name: 'Actions' })[0]);
    await user.click(await screen.findByRole('menuitem', { name: 'Filter' }));
    await user.click(await screen.findByRole('button', { name: 'Call' }));
    await user.click(
      await screen.findByRole('option', { name: 'Spring call' }),
    );
    await waitFor(() => expect(lastQuery().award_call_uuid).toBe('call-1'));
  });
});

describe('getAllocationsQuery', () => {
  const today = DateTime.fromISO('2026-12-24');

  it('asks for live resources ending within the days picked', () => {
    expect(
      getAllocationsQuery(
        'provider-1',
        { ending: { value: 30, label: '' } },
        today,
      ),
    ).toMatchObject({
      effective_end_date_before: '2027-01-23',
      state: ['Creating', 'OK', 'Erred', 'Updating'],
    });
  });

  it('narrows to nothing without filters', () => {
    const query = getAllocationsQuery('provider-1', {}, today);
    expect(query).not.toHaveProperty('effective_end_date_before');
    expect(query).not.toHaveProperty('state');
    expect(query).not.toHaveProperty('offering_uuid');
  });
});

describe('getPostAwardSlots', () => {
  it('leaves out the evaluation, other offerings and other proposals', () => {
    const own = slot();
    expect(
      getPostAwardSlots(resource(), [
        own,
        slot({ phase: 'evaluation' }),
        slot({ requested_offering_uuid: 'requested-2' }),
        slot({ proposal_uuid: 'proposal-2' }),
      ]),
    ).toEqual([own]);
  });
});
