import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callReviewerPoolsList,
  coiDisclosuresList,
  coiDisclosuresWithdraw,
  externalLinksList,
  myAssignmentBatchesList,
  nestedReviewerProfileExpertiseDestroy,
  nestedReviewerProfileExpertiseList,
  nestedReviewerProfilePublicationsList,
  proposalExpertAvailabilityAnswer,
  proposalExpertAvailabilityList,
  proposalExpertContractsList,
  proposalMyTasksList,
  proposalRoleAssignmentsList,
  reviewerProfilesMeRetrieve,
  rolesList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { useModal } from 'waldur-ui';

import { App } from './App';
import { AvailabilityAnswerDialog } from './profile/AvailabilitySection';

// The test environment's location is a mock the History API does not move:
// the page is chosen here instead.
vi.mock('./router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./router')>()),
  useRoute: () => ({ page: 'profile' }),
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

const EXPERTISE = [
  {
    uuid: 'e1',
    expertise_keyword: 'Turbulence modelling',
    proficiency_level: 'expert',
    expertise_category_name: '',
    years_experience: 12,
  },
];

// Newest first, as the API lists them.
const PUBLICATIONS = [
  {
    uuid: 'pub-new',
    title: 'Newer paper',
    venue: 'Wind Energy',
    publication_year: 2024,
    doi: '10.1000/xyz',
  },
  {
    uuid: 'pub-old',
    title: 'Older paper',
    venue: 'J. Fluid Mech.',
    publication_year: 2015,
  },
];

const profile = (extra = {}) => ({
  uuid: 'profile-1',
  orcid_id: '0000-0002-1825-0097',
  orcid_last_sync: '2026-12-01T10:00:00Z',
  ...extra,
});

const round = (uuid: string, extra = {}) => ({
  round_uuid: uuid,
  round_name: `Cut-off ${uuid}`,
  round_cutoff_time: '2027-03-01T12:00:00Z',
  round_lifecycle_state: 'open',
  call_uuid: 'regular',
  call_name: 'Regular access 2027',
  user_uuid: 'expert-1',
  user_full_name: 'Expert One',
  panels: [{ uuid: 'pn1', name: 'Engineering', is_chair: true }],
  expert_answer: null,
  expert_note: '',
  expert_answered_at: null,
  office_decision: null,
  office_note: '',
  office_decided_at: null,
  office_decided_by_full_name: null,
  is_available: false,
  ...extra,
});

const renderApp = () =>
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

describe('Expert workspace: Profile & availability', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usersMeRetrieve).mockResolvedValue({
      data: {
        uuid: 'expert-1',
        agreement_date: '2026-01-01T00:00:00Z',
        is_staff: false,
        permissions: [],
        call_positions: ['panel_chair'],
        micro_apps: { 'expert-workspace': true },
      },
    } as any);
    vi.mocked(rolesList).mockResolvedValue(page([]));
    vi.mocked(externalLinksList).mockResolvedValue(page([]));
    // The sidebar's Tasks count.
    vi.mocked(proposalExpertContractsList).mockResolvedValue(page([]));
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(page([]));
    vi.mocked(callReviewerPoolsList).mockResolvedValue(page([]));
    vi.mocked(myAssignmentBatchesList).mockResolvedValue({ data: [] } as any);
    vi.mocked(proposalMyTasksList).mockResolvedValue(page([]));

    vi.mocked(reviewerProfilesMeRetrieve).mockResolvedValue({
      data: profile(),
    } as any);
    vi.mocked(nestedReviewerProfileExpertiseList).mockResolvedValue(
      page(EXPERTISE),
    );
    vi.mocked(nestedReviewerProfilePublicationsList).mockResolvedValue(
      page(PUBLICATIONS),
    );
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(page([]));
    vi.mocked(coiDisclosuresList).mockResolvedValue(page([]));
  });

  // jsdom has no scrollIntoView: the scroll tests stub it, and it goes
  // back to what it was after each test.
  const scrollIntoView = Element.prototype.scrollIntoView;

  afterEach(() => {
    vi.restoreAllMocks();
    window.location.href = 'http://localhost/';
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  it('shows ORCID, expertise and publications, newest first', async () => {
    renderApp();
    expect(await screen.findByText('Turbulence modelling')).toBeTruthy();
    expect(screen.getByTestId('orcid-connected').textContent).toContain(
      '0000-0002-1825-0097',
    );
    expect(screen.getByRole('button', { name: 'Sync ORCID' })).toBeTruthy();
    expect(await screen.findByText('Newer paper')).toBeTruthy();
    expect(
      screen.getAllByText(/^(Newer|Older) paper$/).map((e) => e.textContent),
    ).toEqual(['Newer paper', 'Older paper']);
  });

  it('offers to connect ORCID when the profile has none', async () => {
    vi.mocked(reviewerProfilesMeRetrieve).mockResolvedValue({
      data: profile({ orcid_id: null, orcid_last_sync: null }),
    } as any);
    renderApp();
    expect(
      await screen.findByRole('button', { name: 'Connect ORCID' }),
    ).toBeTruthy();
  });

  it('removes an expertise keyword after confirming', async () => {
    const user = userEvent.setup();
    vi.mocked(nestedReviewerProfileExpertiseDestroy).mockResolvedValue(
      {} as any,
    );
    renderApp();
    await screen.findByText('Turbulence modelling');
    const row = screen.getByRole('row', { name: /Turbulence modelling/ });
    await user.click(within(row).getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByText('Remove'));
    // The confirmation is the modal mock's, which says yes.
    await waitFor(() =>
      expect(nestedReviewerProfileExpertiseDestroy).toHaveBeenCalledWith({
        path: { reviewer_profile_uuid: 'profile-1', uuid: 'e1' },
      }),
    );
  });

  it('asks for the user’s own disclosures only', async () => {
    vi.mocked(coiDisclosuresList).mockResolvedValue(
      page([
        {
          uuid: 'd1',
          call_name: '',
          personal_relationships: [
            { name: 'Ann Lee', relationship_type: 'co-author' },
          ],
          other_conflicts_description: '',
          certification_date: '2026-12-01T10:00:00Z',
          created: '2026-12-01T10:00:00Z',
          valid_until: '2027-12-01',
          is_current: true,
        },
      ]),
    );
    renderApp();
    const row = await screen.findByTestId('disclosure-row');
    expect(row.textContent).toContain('General');
    expect(row.textContent).toContain('Ann Lee, co-author');
    expect(vi.mocked(coiDisclosuresList).mock.calls[0][0].query).toMatchObject({
      reviewer_uuid: 'profile-1',
    });
  });

  it('withdraws a current disclosure after confirming, and offers nothing on a withdrawn one', async () => {
    const user = userEvent.setup();
    vi.mocked(coiDisclosuresList).mockResolvedValue(
      page([
        {
          uuid: 'd1',
          call_name: 'Spring call',
          personal_relationships: [],
          other_conflicts_description: '',
          certification_date: '2026-12-01T10:00:00Z',
          created: '2026-12-01T10:00:00Z',
          valid_until: '2099-12-01',
          is_current: true,
          withdrawn_at: null,
        },
        {
          uuid: 'd2',
          call_name: 'Autumn call',
          personal_relationships: [],
          other_conflicts_description: '',
          certification_date: '2026-10-01T10:00:00Z',
          created: '2026-10-01T10:00:00Z',
          valid_until: '2099-10-01',
          is_current: false,
          withdrawn_at: '2026-11-01T10:00:00Z',
        },
      ]),
    );
    vi.mocked(coiDisclosuresWithdraw).mockResolvedValue({} as any);
    renderApp();
    const rows = await screen.findAllByTestId('disclosure-row');
    expect(rows).toHaveLength(2);
    expect(
      within(rows[1]).queryByRole('button', { name: /Withdraw/ }),
    ).toBeNull();
    expect(rows[1].textContent).toContain('Withdrawn');
    await user.click(
      within(rows[0]).getByRole('button', {
        name: 'Withdraw disclosure for Spring call',
      }),
    );
    // The confirmation is the modal mock's, which says yes.
    await waitFor(() =>
      expect(coiDisclosuresWithdraw).toHaveBeenCalledWith({
        path: { uuid: 'd1' },
      }),
    );
  });

  it('offers no withdrawal on an expired disclosure', async () => {
    vi.mocked(coiDisclosuresList).mockResolvedValue(
      page([
        {
          uuid: 'd1',
          call_name: 'Spring call',
          personal_relationships: [],
          other_conflicts_description: '',
          certification_date: '2025-01-01T10:00:00Z',
          created: '2025-01-01T10:00:00Z',
          valid_until: '2026-01-05',
          // The API leaves an expired disclosure current.
          is_current: true,
          withdrawn_at: null,
        },
      ]),
    );
    renderApp();
    const row = await screen.findByTestId('disclosure-row');
    expect(row.textContent).toContain('Expired');
    expect(within(row).queryByRole('button', { name: /Withdraw/ })).toBeNull();
  });

  it('reads the list again when a withdrawal is refused', async () => {
    const user = userEvent.setup();
    const disclosure = {
      uuid: 'd1',
      call_name: 'Spring call',
      personal_relationships: [],
      other_conflicts_description: '',
      certification_date: '2026-12-01T10:00:00Z',
      created: '2026-12-01T10:00:00Z',
      valid_until: '2099-12-01',
      is_current: true,
      withdrawn_at: null,
    };
    // Withdrawn elsewhere meanwhile: the API refuses, the list has moved on.
    vi.mocked(coiDisclosuresList)
      .mockResolvedValueOnce(page([disclosure]))
      .mockResolvedValue(
        page([
          {
            ...disclosure,
            is_current: false,
            withdrawn_at: '2026-12-21T10:00:00Z',
          },
        ]),
      );
    vi.mocked(coiDisclosuresWithdraw).mockRejectedValue({
      response: {
        status: 400,
        data: ['This disclosure is no longer current.'],
      },
    });
    renderApp();
    const row = await screen.findByTestId('disclosure-row');
    await user.click(
      within(row).getByRole('button', {
        name: 'Withdraw disclosure for Spring call',
      }),
    );
    await waitFor(() =>
      expect(
        within(screen.getByTestId('disclosure-row')).queryByRole('button', {
          name: /Withdraw/,
        }),
      ).toBeNull(),
    );
    expect(coiDisclosuresList).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('disclosure-row').textContent).toContain(
      'Withdrawn',
    );
  });

  it('lists the coming cut-offs with what counts, and answers for one', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(
      page([
        round('r1'),
        round('r2', {
          expert_answer: 'available',
          office_decision: 'unavailable',
          office_note: 'Over the limit',
        }),
      ]),
    );
    vi.mocked(proposalExpertAvailabilityAnswer).mockResolvedValue({
      data: round('r1', { expert_answer: 'available' }),
    } as any);
    renderApp();
    const rows = await screen.findAllByTestId('availability-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Not answered');
    expect(rows[0].textContent).toContain('Engineering (chair)');
    expect(rows[1].textContent).toContain('Not available');
    expect(
      within(rows[1]).getByTestId('office-decision').textContent,
    ).toContain('Over the limit');
    expect(screen.getByText('1 to answer')).toBeTruthy();

    await user.click(within(rows[0]).getByRole('button', { name: 'Answer' }));
    expect(useModal().openDialog).toHaveBeenCalledWith(
      AvailabilityAnswerDialog,
      {
        resolve: { row: expect.objectContaining({ round_uuid: 'r1' }) },
        size: 'md',
      },
    );
  });

  it('opens at the availability when a link names it, once its rows are in', async () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.id);
    };
    window.location.href = 'http://localhost/profile/#availability';
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(
      page([round('r1')]),
    );
    renderApp();
    await screen.findByTestId('availability-row');
    await waitFor(() => expect(scrolled).toEqual(['availability']));
  });

  it('stays at the top when no link names the availability', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    window.location.href = 'http://localhost/profile/';
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(
      page([round('r1')]),
    );
    renderApp();
    await screen.findByTestId('availability-row');
    expect(scrolled).not.toHaveBeenCalled();
  });

  it('sends the answer the dialog is given', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalExpertAvailabilityAnswer).mockResolvedValue({
      data: round('r1', { expert_answer: 'available' }),
    } as any);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AvailabilityAnswerDialog resolve={{ row: round('r1') as any }} />
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole('radio', { name: 'Available' }));
    await user.type(screen.getByRole('textbox'), ' Three at most ');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(proposalExpertAvailabilityAnswer).toHaveBeenCalledWith({
        body: { round_uuid: 'r1', available: true, note: 'Three at most' },
      }),
    );
  });

  it('shows the availability without a reviewer profile, and offers to create one', async () => {
    vi.mocked(reviewerProfilesMeRetrieve).mockRejectedValue({
      response: { status: 404 },
    });
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(
      page([round('r1')]),
    );
    renderApp();
    expect(
      await screen.findByRole('button', { name: 'Create reviewer profile' }),
    ).toBeTruthy();
    expect(screen.getAllByTestId('availability-row')).toHaveLength(1);
    expect(coiDisclosuresList).not.toHaveBeenCalled();
  });

  it('tells the expert their answer does not change a decision the managers made', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AvailabilityAnswerDialog
          resolve={{
            row: round('r2', {
              expert_answer: 'available',
              office_decision: 'unavailable',
            }) as any,
          }}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('decided-by-office').textContent).toContain(
      'not available',
    );
  });
});
