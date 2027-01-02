import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureApiClient } from 'waldur-api-client';
import {
  externalLinksList,
  proposalMyTasksList,
  proposalProposalsChecklistRetrieve,
  proposalProposalsList,
  proposalProposalsListUsersList,
  proposalProposalsResourcesList,
  proposalProposalsRetrieve,
  proposalProposalsWorkflowStatesList,
  proposalPublicCallsCheckEligibilityRetrieve,
  proposalPublicCallsList,
  proposalPublicCallsRetrieve,
  rolesList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { CreateProposalDialog } from 'waldur-proposals';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { createTablesStore } from 'waldur-table';
import { useModal } from 'waldur-ui';

import { App } from './App';
import { proposalDraftKey } from './proposal/ProposalForm';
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

const proposal = (extra = {}) => ({
  uuid: 'p1',
  name: 'Quantum study',
  state: 'submitted',
  call_uuid: 'call-1',
  call_name: 'Regular access',
  round: { uuid: 'r1', name: 'Round 1' },
  change_requests: [],
  ...extra,
});

/** Puts the user on the proposal's team, as its manager. */
const joinTeam = () => {
  vi.mocked(rolesList).mockResolvedValue(
    page([
      {
        uuid: 'role-1',
        name: 'PROPOSAL.MANAGER',
        description: 'Proposal manager',
        content_type: 'proposal',
        is_active: true,
        permissions: ['PROPOSAL.MANAGE', 'PROPOSAL.UPDATE'],
      },
    ]),
  );
  vi.mocked(usersMeRetrieve).mockResolvedValue({
    data: {
      uuid: 'me',
      agreement_date: '2026-01-01T00:00:00Z',
      is_staff: false,
      permissions: [
        {
          role_name: 'PROPOSAL.MANAGER',
          scope_type: 'proposal',
          scope_uuid: 'p1',
        },
      ],
      micro_apps: { 'applicant-workspace': true },
    },
  } as any);
};

const openProposal = (extra = {}) => {
  vi.mocked(proposalProposalsRetrieve).mockResolvedValue({
    data: proposal(extra),
  } as any);
  renderApp('/proposals/p1/');
};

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
        agreement_date: '2026-01-01T00:00:00Z',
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
    configureApiClient({ apiEndpoint: 'http://localhost:8080/' });
    vi.mocked(rolesList).mockResolvedValue(page([]));
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: call(),
    } as any);
    for (const list of [
      proposalProposalsListUsersList,
      proposalProposalsResourcesList,
      proposalProposalsWorkflowStatesList,
    ]) {
      vi.mocked(list).mockResolvedValue(page([]));
    }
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

  it('sends only changes to submit to its own page of the proposal', async () => {
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        task('changes', { needed: 'submit_changes' }),
        task('respond', {
          needed: 'respond',
          target_section: 'step-response',
        }),
      ]),
    );
    renderApp();
    const changes = await screen.findByRole('link', { name: 'Task changes' });
    expect(changes.getAttribute('href')).toBe('/proposals/p-changes/');
    expect(
      screen.getByRole('link', { name: 'Task respond' }).getAttribute('href'),
    ).toMatch(/\/proposals\/p-respond\/#step-response$/);
  });

  it('opens a draft in the form, to submit', async () => {
    joinTeam();
    openProposal({ state: 'draft' });
    // The phone's floating copy is in the page too.
    expect(
      await screen.findAllByRole('button', { name: /^Submit/ }),
    ).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: /Delete/ })).toBeTruthy();
  });

  describe('what is typed in a draft and not saved', () => {
    const key = proposalDraftKey('me', 'p1');
    const kept = () => JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
    const nameField = () =>
      screen.findByDisplayValue<HTMLInputElement>('Quantum study');

    beforeEach(() => {
      window.sessionStorage.clear();
      joinTeam();
      vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
        data: null,
      } as any);
    });

    it('is back after a reload, saying so', async () => {
      openProposal({ state: 'draft' });
      await userEvent.type(await nameField(), ' two');
      await waitFor(() =>
        expect(kept()).toEqual({
          name: {
            value: 'Quantum study two',
            saved: 'Quantum study',
            from: { value: 'Quantum study' },
          },
        }),
      );
      cleanup();
      openProposal({ state: 'draft' });
      const input =
        await screen.findByDisplayValue<HTMLInputElement>('Quantum study two');
      await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
      expect(input.value).toBe('Quantum study');
      expect(kept()).toBeNull();
    });

    it('gives way to what was saved elsewhere since', async () => {
      window.sessionStorage.setItem(
        key,
        JSON.stringify({ name: { value: 'Mine', saved: 'Older' } }),
      );
      openProposal({ state: 'draft' });
      const input = await nameField();
      expect(
        await screen.findByText(/changed and saved elsewhere since/),
      ).toBeTruthy();
      expect(input.value).toBe('Quantum study');
    });

    it('brings back an answer of a section not open', async () => {
      vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
        data: call({ compliance_checklist: 'c1' }),
      } as any);
      vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
        data: {
          checklist: { uuid: 'c1', name: 'Form' },
          completion: {},
          questions: [
            { uuid: 'q1', question_type: 'text_input', description: 'Aims' },
            { uuid: 'q2', question_type: 'file', description: 'Plan' },
          ],
        },
      } as any);
      const answer = { value: 'Mine', saved: null };
      window.sessionStorage.setItem(
        key,
        JSON.stringify({ compliance_q1: answer, compliance_q2: answer }),
      );
      openProposal({ state: 'draft' });
      await screen.findByText('Restored your answers not saved yet.');
      // A file is not kept.
      await waitFor(() =>
        expect(kept()).toEqual({
          compliance_q1: { ...answer, from: { value: null, modified: null } },
        }),
      );
    });

    it('is said to be kept when leaving the page', async () => {
      vi.mocked(useModal().confirm).mockRejectedValue(undefined);
      openProposal({ state: 'draft' });
      await userEvent.type(await nameField(), ' two');
      await userEvent.click(screen.getByRole('link', { name: 'My proposals' }));
      const [, body] = vi.mocked(useModal().confirm).mock.calls[0];
      expect(body).toContain('kept in this tab');
    });
  });

  it('shows a submitted proposal to read', async () => {
    joinTeam();
    openProposal();
    expect(await screen.findByText('On this page')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
  });

  it('keeps a draft of an archived call read-only', async () => {
    joinTeam();
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: call({ state: 'archived' }),
    } as any);
    openProposal({ state: 'draft' });
    expect(await screen.findByText('This call is archived')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
  });

  it('sends someone who is not on the team to the portal', async () => {
    openProposal({ state: 'draft' });
    expect(
      await screen.findByText('You are not on the team of this proposal'),
    ).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: /Open in the portal/ })
        .getAttribute('href'),
    ).toMatch(/\/proposals\/p1\/$/);
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
  });

  it('says a proposal is not open to the user', async () => {
    vi.mocked(proposalProposalsRetrieve).mockRejectedValue({
      response: { status: 404 },
    });
    renderApp('/proposals/p1/');
    expect(await screen.findByText('Proposal not found')).toBeTruthy();
  });
});
