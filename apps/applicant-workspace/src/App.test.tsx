import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  externalLinksList,
  proposalMyTasksList,
  proposalProposalsList,
  proposalPublicCallsCheckEligibilityRetrieve,
  proposalPublicCallsList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { CreateProposalDialog } from 'waldur-proposals';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { createTablesStore } from 'waldur-table';
import { useModal } from 'waldur-ui';

import { App } from './App';
import { replace } from './router';

vi.mock('waldur-runtime-config', async (original) => ({
  ...(await original<object>()),
  fetchRuntimeConfig: vi.fn(),
}));

const page = (data: unknown[]) =>
  ({
    data,
    response: {
      headers: new Headers({
        'content-type': 'application/json',
        'x-result-count': `${data.length}`,
      }),
    },
  }) as any;

const task = (key: string, extra = {}) => ({
  key,
  needed: 'accept_award',
  needed_label: `Task ${key}`,
  proposal_uuid: `p-${key}`,
  proposal_name: `Proposal ${key}`,
  call_name: 'Regular access',
  due_at: null,
  target_section: null,
  view: 'applicant',
  ...extra,
});

const call = (extra = {}) => ({
  uuid: 'call-1',
  name: 'Regular access',
  customer_name: 'Office',
  description: '',
  state: 'active',
  rounds: [{ uuid: 'r1', status: 'open', cutoff_time: '2099-01-01T00:00:00Z' }],
  has_eligibility_restrictions: false,
  ...extra,
});

// The test setup mocks window.location, which the History API leaves alone.
const setUrl = (url: string) => {
  window.location.href = new URL(url, 'http://localhost/').href;
};

const renderApp = (path = '/') => {
  replace(path);
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <Provider store={createTablesStore()}>
        <App />
      </Provider>
    </QueryClientProvider>,
  );
};

describe('Applicant workspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const method of ['pushState', 'replaceState'] as const) {
      vi.spyOn(window.history, method).mockImplementation((_s, _t, url) =>
        setUrl(String(url)),
      );
    }
    vi.mocked(usersMeRetrieve).mockResolvedValue({
      data: {
        uuid: 'me',
        is_staff: false,
        permissions: [],
        micro_apps: { 'applicant-workspace': true },
      },
    } as any);
    vi.mocked(externalLinksList).mockResolvedValue(page([]));
    vi.mocked(proposalMyTasksList).mockResolvedValue(page([]));
    vi.mocked(proposalProposalsList).mockResolvedValue(page([]));
    vi.mocked(proposalPublicCallsList).mockResolvedValue(page([call()]));
    vi.mocked(fetchRuntimeConfig).mockResolvedValue({} as any);
  });

  afterEach(() => vi.restoreAllMocks());

  it('sends someone without a proposal to the open calls', async () => {
    renderApp();
    const empty = await screen.findByText(/You have no draft/);
    expect(empty).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Open calls' }));
    expect(await screen.findByText('Regular access')).toBeTruthy();
    expect(window.location.pathname).toBe('/calls/');
  });

  it("lists the applicant's own work only", async () => {
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([task('award'), task('decide', { view: 'call_team' })]),
    );
    renderApp();
    const link = await screen.findByRole('link', { name: 'Task award' });
    expect(link.getAttribute('href')).toMatch(/\/proposals\/p-award\/$/);
    expect(screen.queryByText('Task decide')).toBeNull();
    const queries = vi
      .mocked(proposalProposalsList)
      .mock.calls.map(([options]) => options.query);
    expect(queries.length).toBeGreaterThan(1);
    expect(queries.every((query) => query.as_role === 'applicant')).toBe(true);
  });

  it('starts a proposal in the open round of a call', async () => {
    renderApp('/calls/');
    const apply = await screen.findByRole('button', { name: 'Apply to call' });
    await waitFor(() =>
      expect((apply as HTMLButtonElement).disabled).toBe(false),
    );
    await userEvent.click(apply);
    const [dialog, options] = vi.mocked(useModal().openDialog).mock.calls[0];
    expect(dialog).toBe(CreateProposalDialog);
    expect((options as any).resolve).toMatchObject({
      call: { uuid: 'call-1' },
      round: { uuid: 'r1' },
    });
  });

  it('refuses an applicant the call does not accept, saying why', async () => {
    vi.mocked(proposalPublicCallsList).mockResolvedValue(
      page([call({ has_eligibility_restrictions: true })]),
    );
    vi.mocked(proposalPublicCallsCheckEligibilityRetrieve).mockResolvedValue({
      data: {
        is_eligible: false,
        restrictions: [],
        reasons: [
          { code: 'applicant_capacity', message: 'You hold 3 of 3 places.' },
        ],
      },
    } as any);
    renderApp('/calls/');
    const card = await screen.findByTestId('model-card');
    await waitFor(() =>
      expect(card.textContent).toContain('You hold 3 of 3 places.'),
    );
    expect(
      within(card).getByRole<HTMLButtonElement>('button', { name: /Apply/ })
        .disabled,
    ).toBe(true);
  });

  it('says so when the settings did not load', async () => {
    vi.mocked(fetchRuntimeConfig).mockRejectedValue(new Error('down'));
    renderApp('/calls/');
    expect(await screen.findByText(/Could not load the settings/)).toBeTruthy();
  });

  it('applies on the external site where the portal only lists calls', async () => {
    vi.mocked(fetchRuntimeConfig).mockResolvedValue({
      FEATURES: { marketplace: { call_only: true } },
    } as any);
    vi.mocked(proposalPublicCallsList).mockResolvedValue(
      page([
        call({ external_url: 'https://calls.example.org/' }),
        call({ uuid: 'call-2', name: 'No site' }),
      ]),
    );
    renderApp('/calls/');
    expect(await screen.findByText('No site')).toBeTruthy();
    // Only the call that names a site has somewhere to apply.
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: 'Apply to call' }),
      ).toHaveLength(1),
    );
    const assign = vi
      .spyOn(window.location, 'assign')
      .mockImplementation(() => {});
    await userEvent.click(
      screen.getByRole('button', { name: 'Apply to call' }),
    );
    expect(assign).toHaveBeenCalledWith('https://calls.example.org/');
    expect(useModal().openDialog).not.toHaveBeenCalled();
  });
});
