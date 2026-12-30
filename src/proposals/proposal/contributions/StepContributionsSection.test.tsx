import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsAwardedResourcesList,
  proposalProposalsContributionsList,
  proposalProposalsResourcesList,
  proposalProposalsRunsList,
  proposalProposalsStepChecklistResponsesList,
} from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { StepContributionsSection } from './StepContributionsSection';

const toggleRow = vi.hoisted(() => vi.fn());

vi.mock('waldur-table/src/useTable', () => ({
  useTable: (options) => ({
    fetch: vi.fn(),
    fetchData: options.fetchData,
    filter: options.filter,
    toggled: {},
    toggleRow,
  }),
}));

// The table as a list of whole rows: each row's cells, its actions and its
// details together, as one opened row reads.
vi.mock('waldur-table/src/BaseTable', async () => {
  const { useEffect, useState } = await import('react');
  return {
    default: ({ fetchData, filter, columns, rowActions, expandableRow }) => {
      const [rows, setRows] = useState([]);
      useEffect(() => {
        fetchData().then((result) => setRows(result.rows));
      }, [fetchData, filter]);
      return (
        <div>
          {rows.map((row) => (
            <div key={row.uuid} data-testid="step-contribution">
              {columns.map((column, index) => (
                <span key={index}>{column.render({ row })}</span>
              ))}
              {rowActions?.({ row })}
              {expandableRow?.({ row })}
            </div>
          ))}
        </div>
      );
    },
  };
});

// The menu shut never draws its items: here they are always in sight.
vi.mock('waldur-table/src/ActionsDropdown', async (original) => ({
  ...(await original<object>()),
  ActionsDropdown: ({ children }) => <div>{children}</div>,
}));

vi.mock('waldur-ui/src/Menu/MenuActionItem', () => ({
  MenuActionItem: ({ label, action, disabled }) => (
    <button type="button" onClick={action} disabled={disabled}>
      {label}
    </button>
  ),
}));

vi.mock('@/resource/actions/ActionItem', () => ({
  ActionItem: ({ title, action, disabled }) => (
    <button type="button" onClick={action} disabled={disabled}>
      {title}
    </button>
  ),
}));

vi.mock('../StepChecklistSection', () => ({
  StepChecklistSection: () => <div>Step form</div>,
}));

const proposal = { uuid: 'proposal-1' } as any;

const step = {
  call_step_uuid: 'step-ta',
  step_name: 'Technical assessment',
  status: 'active',
  per_requested_offering: true,
  checklist_status: { has_checklist: true },
} as any;

const slot = (overrides: Record<string, unknown>) => ({
  call_step_uuid: 'step-ta',
  is_per_offering: true,
  contributor_full_name: null,
  status: 'pending',
  outcome: '',
  conditions: '',
  comment: '',
  can_fill: false,
  stands: true,
  ...overrides,
});

const page = (data: any[]) => Promise.resolve({ data }) as any;

describe('StepContributionsSection', () => {
  beforeEach(() => {
    vi.mocked(useUser).mockReturnValue(undefined);
    vi.mocked(proposalProposalsStepChecklistResponsesList).mockImplementation(
      () => page([]),
    );
  });

  it('shows one card per requested offering, fillable only by its team', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({ uuid: 'c-hpc', offering_name: 'HPC', can_fill: true }),
        slot({ uuid: 'c-gpu', offering_name: 'GPU' }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );

    const cards = await screen.findAllByTestId('step-contribution');
    expect(cards).toHaveLength(2);
    expect(
      within(cards[0]).getByRole('button', { name: /Submit contribution/ }),
    ).toBeInTheDocument();
    expect(
      within(cards[1]).queryByRole('button', { name: /Submit contribution/ }),
    ).not.toBeInTheDocument();
  });

  it('tells an additional assessment of an offering from its own, each with its author', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-own',
          offering_name: 'HPC',
          status: 'submitted',
          outcome: 'accepted',
          contributor_uuid: 'u-1',
          contributor_full_name: 'Ada Own',
        }),
        slot({
          uuid: 'c-extra',
          offering_name: 'HPC',
          is_additional: true,
          status: 'submitted',
          outcome: 'rejected',
          contributor_uuid: 'u-2',
          contributor_full_name: 'Bo Further',
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );

    expect(await screen.findAllByText('HPC')).toHaveLength(2);
    expect(screen.getByText('Additional assessment')).toBeInTheDocument();
    expect(screen.getByText('Submitted by Ada Own')).toBeInTheDocument();
    expect(screen.getByText('Submitted by Bo Further')).toBeInTheDocument();
    expect(
      screen.getByText(/unless one of its additional assessments is picked/),
    ).toBeInTheDocument();
  });

  const assessments = (own = {}, extra = {}) => [
    slot({
      uuid: 'c-own',
      offering_name: 'HPC',
      requested_offering_uuid: 'ro-hpc',
      status: 'submitted',
      outcome: 'accepted',
      ...own,
    }),
    slot({
      uuid: 'c-extra',
      offering_name: 'HPC',
      requested_offering_uuid: 'ro-hpc',
      is_additional: true,
      status: 'submitted',
      outcome: 'rejected',
      contributor_uuid: 'u-2',
      contributor_full_name: 'Bo Further',
      ...extra,
    }),
  ];

  it('asks whoever picks for the assessment that stands', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page(assessments({ can_pick: true }, { can_pick: true })),
    );
    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );
    expect(await screen.findByTestId('assessments-to-pick')).toHaveTextContent(
      'Several assessments of HPC are submitted',
    );
    expect(
      screen.getAllByRole('button', { name: 'Pick this assessment' }),
    ).toHaveLength(2);
  });

  it('marks the picked one, which may still be changed', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page(
        assessments(
          { can_pick: true, stands: false },
          { is_picked: true, picked_by_full_name: 'Mia Manager' },
        ),
      ),
    );
    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );
    expect(await screen.findByText('Picked')).toBeInTheDocument();
    expect(screen.getByText('Not picked')).toBeInTheDocument();
    expect(screen.getByTestId('contribution-picked')).toHaveTextContent(
      'Picked by Mia Manager',
    );
    expect(screen.queryByTestId('assessments-to-pick')).not.toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Pick this assessment' }),
    ).toHaveLength(1);
  });

  it('tells the team that another assessment than theirs was picked', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page(assessments({ stands: false }).slice(0, 1)),
    );
    renderWithProviders(
      <StepContributionsSection
        proposal={proposal}
        workflowStates={[{ ...step, status: 'completed' } as any]}
      />,
    );
    expect(await screen.findByText('Not picked')).toBeInTheDocument();
  });

  it('offers adding an assessment, and taking back one’s own', async () => {
    vi.mocked(useUser).mockReturnValue({ uuid: 'u-2' } as any);
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({ uuid: 'c-gpu', offering_name: 'GPU', can_add_assessment: true }),
        slot({
          uuid: 'c-extra',
          offering_name: 'HPC',
          is_additional: true,
          can_fill: true,
          contributor_uuid: 'u-2',
        }),
      ]),
    );
    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );
    expect(
      await screen.findByRole('button', { name: 'Add your own assessment' }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Take back your assessment' }),
    ).toHaveLength(1);
  });

  it('names the author of an additional assessment still open, not as its submitter', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-extra',
          offering_name: 'HPC',
          is_additional: true,
          status: 'pending',
          contributor_uuid: 'u-2',
          contributor_full_name: 'Bo Further',
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );

    expect(
      await screen.findByText('Additional assessment · Bo Further'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Submitted by/)).not.toBeInTheDocument();
  });

  it('tells the team what the proposal asks of its offering and how to answer', async () => {
    vi.mocked(proposalProposalsResourcesList).mockImplementation(() =>
      page([
        {
          requested_offering: {
            uuid: 'ro-hpc',
            components: [
              {
                type: 'cpu_hours',
                name: 'CPU Core Hours',
                measured_unit: 'hours',
              },
            ],
          },
          limits: { cpu_hours: 400000 },
        },
      ]),
    );
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-hpc',
          offering_name: 'HPC',
          requested_offering_uuid: 'ro-hpc',
          can_fill: true,
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection
        proposal={proposal}
        workflowStates={[
          {
            ...step,
            step_description: 'Assess whether the proposal can run there.',
            contribution_outcomes: [
              'accepted',
              'conditionally_accepted',
              'rejected',
            ],
          },
        ]}
      />,
    );

    // Said once, in the box of the one who fills the card.
    expect(
      await screen.findAllByText('Assess whether the proposal can run there.'),
    ).toHaveLength(1);
    const requested = await screen.findByTestId('contribution-requested');
    expect(requested).toHaveTextContent('Requested amounts');
    expect(within(requested).getByText(/CPU Core Hours/)).toBeInTheDocument();
    expect(within(requested).getByText('400,000 hours')).toBeInTheDocument();
    const guidance = screen.getByTestId('contribution-guidance');
    expect(guidance).toHaveTextContent(
      'Assess whether the proposal can run there.',
    );
    expect(guidance).toHaveTextContent('Fill in the form, then submit one of:');
    expect(within(guidance).getByText('Conditionally accepted')).toBeVisible();
  });

  describe('on a step of an extension', () => {
    const storage = {
      uuid: 'ro-storage',
      components: [{ type: 'storage', name: 'Storage', measured_unit: 'TB' }],
    };
    const extensionStep = {
      ...step,
      step_name: 'Extension request assessment',
      phase: 'extension',
      run_uuid: 'run-1',
    };
    const storageSlot = slot({
      uuid: 'c-storage',
      offering_name: 'Research Data Storage',
      requested_offering_uuid: 'ro-storage',
    });

    beforeEach(() => {
      vi.mocked(proposalProposalsResourcesList).mockImplementation(() =>
        page([{ requested_offering: storage, limits: { storage: 10 } }]),
      );
      vi.mocked(proposalProposalsAwardedResourcesList).mockImplementation(() =>
        page([
          {
            requested_offering: storage,
            limits: { storage: 20 },
            resource: 'res-storage',
            resource_name: 'Storage allocation',
          },
        ]),
      );
      vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
        page([storageSlot]),
      );
    });

    it('shows what the extension asks of the offering, not the original request', async () => {
      vi.mocked(proposalProposalsRunsList).mockImplementation(() =>
        page([
          {
            uuid: 'run-1',
            phase: 'extension',
            state: 'open',
            requested_end_date: '2028-06-30',
            requested_limits: { 'res-storage': { storage: 30 } },
          },
        ]),
      );

      renderWithProviders(
        <StepContributionsSection
          proposal={{ ...proposal, state: 'accepted' }}
          workflowStates={[extensionStep]}
        />,
      );

      const requested = await screen.findByTestId('contribution-requested');
      expect(requested).toHaveTextContent(
        'Asked of Research Data Storage by the extension',
      );
      expect(requested).toHaveTextContent('New end date');
      expect(requested).toHaveTextContent('Storage: 30 TB (awarded: 20 TB)');
      expect(requested).not.toHaveTextContent('10 TB');
    });

    it('says when the extension asks no more of the offering', async () => {
      vi.mocked(proposalProposalsRunsList).mockImplementation(() =>
        page([
          {
            uuid: 'run-1',
            phase: 'extension',
            state: 'open',
            requested_end_date: '2028-06-30',
            requested_limits: {},
          },
        ]),
      );

      renderWithProviders(
        <StepContributionsSection
          proposal={{ ...proposal, state: 'accepted' }}
          workflowStates={[extensionStep]}
        />,
      );

      const requested = await screen.findByTestId('contribution-requested');
      expect(requested).toHaveTextContent(
        'No more resources are asked of this offering.',
      );
      expect(requested).not.toHaveTextContent('10 TB');
    });

    it('shows what was awarded on a final report step', async () => {
      vi.mocked(proposalProposalsRunsList).mockImplementation(() =>
        page([
          {
            uuid: 'run-1',
            phase: 'closing',
            state: 'open',
            requested_end_date: null,
            requested_limits: {},
          },
        ]),
      );

      renderWithProviders(
        <StepContributionsSection
          proposal={{ ...proposal, state: 'accepted' }}
          workflowStates={[{ ...extensionStep, phase: 'closing' }]}
        />,
      );

      const requested = await screen.findByTestId('contribution-requested');
      expect(requested).toHaveTextContent('Awarded from Research Data Storage');
      expect(requested).toHaveTextContent('Storage: 20 TB');
    });
  });

  it('keeps a paused slot on a running step, and drops a lapsed one once it ended', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-paused',
          offering_name: 'HPC',
          status: 'expired',
          can_fill: true,
          submitted_at: null,
        }),
        slot({
          uuid: 'c-lapsed',
          call_step_uuid: 'step-done',
          offering_name: 'GPU',
          status: 'expired',
          submitted_at: null,
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection
        proposal={proposal}
        workflowStates={[
          step,
          { ...step, call_step_uuid: 'step-done', status: 'completed' },
        ]}
      />,
    );

    const cards = await screen.findAllByTestId('step-contribution');
    expect(cards).toHaveLength(1);
    expect(within(cards[0]).getByText('HPC')).toBeInTheDocument();
    expect(within(cards[0]).getByText('Paused')).toBeInTheDocument();
    // Paused is not open: nothing to fill until it resumes.
    expect(
      within(cards[0]).queryByRole('button', { name: /Submit contribution/ }),
    ).not.toBeInTheDocument();
  });

  it('gives no verdict for a contribution withdrawn after it was submitted', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-hpc',
          offering_name: 'HPC',
          status: 'withdrawn',
          outcome: 'rejected',
          submitted_at: '2026-12-01T10:00:00Z',
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );

    expect(await screen.findByText('Withdrawn')).toBeInTheDocument();
    expect(screen.queryByText('Rejected')).not.toBeInTheDocument();
  });

  it('shows the outcome and conditions of a submitted contribution', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-hpc',
          offering_name: 'HPC',
          status: 'submitted',
          outcome: 'conditionally_accepted',
          conditions: 'At most 512 nodes per job',
          contributor_uuid: 'user-alice',
          contributor_full_name: 'Alice Manager',
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );

    expect(
      await screen.findByText('Conditionally accepted'),
    ).toBeInTheDocument();
    expect(screen.getByText('At most 512 nodes per job')).toBeInTheDocument();
    expect(screen.getByText('Submitted by Alice Manager')).toBeInTheDocument();
  });

  describe('extending one deadline', () => {
    const open = slot({
      uuid: 'c-hpc',
      offering_name: 'HPC',
      due_at: '2099-01-10T12:00:00Z',
      step_deadline: '2099-01-10T12:00:00Z',
    });
    const renderAs = (user: any, contribution: any, onStep: any = step) => {
      vi.mocked(useUser).mockReturnValue(user);
      vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
        page([contribution]),
      );
      renderWithProviders(
        <StepContributionsSection
          proposal={proposal}
          workflowStates={[onStep]}
        />,
      );
      return screen.findByTestId('step-contribution');
    };
    const action = (card: HTMLElement) =>
      within(card).queryByRole('button', { name: 'Extend deadline' });
    const staff = { uuid: 'staff', is_staff: true };

    it('is offered to those overseeing an open contribution', async () => {
      expect(action(await renderAs(staff, open))).toBeInTheDocument();
    });

    it.each([
      ['an evaluator', { uuid: 'eve', permissions: [] }, open, step],
      ['a submitted one', staff, { ...open, status: 'submitted' }, step],
      [
        'a step without deadline',
        staff,
        { ...open, step_deadline: null },
        step,
      ],
      ['a finished step', staff, open, { ...step, status: 'completed' }],
      [
        "an applicant's step",
        staff,
        open,
        // An acceptance step is listed here; the other applicant steps
        // are shown with what they respond to.
        { ...step, kind: 'applicant_action', outcome_set: 'acceptance' },
      ],
    ])('is not offered for %s', async (_, user, contribution, onStep) => {
      expect(action(await renderAs(user, contribution, onStep))).toBeNull();
    });

    it('tells the own date of an extended contribution', async () => {
      const card = await renderAs(staff, {
        ...open,
        due_at: '2099-01-20T12:00:00Z',
        is_extended: true,
      });
      expect(card).toHaveTextContent(/Due .*20.*, extended from .*10/);
    });

    it('tells the times of a same-day extension', async () => {
      const card = await renderAs(staff, {
        ...open,
        due_at: '2099-01-10T18:00:00Z',
        is_extended: true,
      });
      expect(card).toHaveTextContent(
        `Due ${formatDateTime('2099-01-10T18:00:00Z')}, extended from ${formatDateTime('2099-01-10T12:00:00Z')}`,
      );
    });

    // The step's deadline moved earlier without it: nobody gave it more time.
    it('does not take a date left behind by its step for an extension', async () => {
      const card = await renderAs(staff, {
        ...open,
        due_at: '2099-01-20T12:00:00Z',
        is_extended: false,
      });
      expect(card).not.toHaveTextContent('extended from');
    });

    it('tells only the due date of one not extended', async () => {
      const card = await renderAs(staff, open);
      expect(card).not.toHaveTextContent('extended from');
    });
  });

  it('does not name a contributor the viewer may not know', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-hpc',
          offering_name: 'HPC',
          status: 'submitted',
          outcome: 'accepted',
          contributor_uuid: null,
          contributor_full_name: 'Contributor',
          submitted_at: '2026-01-02T10:00:00Z',
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );

    const card = await screen.findByTestId('step-contribution');
    expect(within(card).getByText(/^Submitted /)).toBeInTheDocument();
    expect(within(card).queryByText(/Submitted by/)).not.toBeInTheDocument();
  });

  it("shows a blind step's contributors by their labels", async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-1',
          is_per_offering: false,
          status: 'submitted',
          contributor_uuid: null,
          contributor_full_name: 'Contributor 1',
          comment: 'Agree.',
        }),
        slot({
          uuid: 'c-2',
          is_per_offering: false,
          status: 'submitted',
          contributor_uuid: null,
          contributor_full_name: 'Contributor 2',
          comment: 'Disagree.',
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection
        proposal={proposal}
        workflowStates={[{ ...step, per_requested_offering: false }]}
      />,
    );

    const cards = await screen.findAllByTestId('step-contribution');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByText('Contributor 1')).toBeInTheDocument();
    expect(within(cards[1]).getByText('Contributor 2')).toBeInTheDocument();
    expect(screen.queryByText(/Submitted by/)).not.toBeInTheDocument();
  });

  it('offers no submission on a submitted contribution', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-hpc',
          offering_name: 'HPC',
          status: 'submitted',
          outcome: 'accepted',
          can_fill: true,
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );

    const card = await screen.findByTestId('step-contribution');
    expect(
      within(card).queryByRole('button', { name: /Submit contribution/ }),
    ).not.toBeInTheDocument();
  });

  it('offers no submission once the step is over', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([slot({ uuid: 'c-hpc', offering_name: 'HPC', can_fill: true })]),
    );

    renderWithProviders(
      <StepContributionsSection
        proposal={proposal}
        workflowStates={[{ ...step, status: 'completed' }]}
      />,
    );

    const card = await screen.findByTestId('step-contribution');
    expect(
      within(card).queryByRole('button', { name: /Submit contribution/ }),
    ).not.toBeInTheDocument();
  });

  it('renders nothing without contributions', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([]),
    );

    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );

    await vi.waitFor(() =>
      expect(proposalProposalsContributionsList).toHaveBeenCalled(),
    );
    expect(screen.queryByTestId('step-contribution')).not.toBeInTheDocument();
  });
});

describe('StepContributionsSection on a step only the lead writes', () => {
  const leadOnlyStep = {
    call_step_uuid: 'step-cr',
    step_name: 'Consolidated report',
    status: 'active',
    per_requested_offering: false,
    contributors_lead_only: true,
    checklist_status: { has_checklist: true },
  } as any;

  beforeEach(() => {
    vi.mocked(proposalProposalsStepChecklistResponsesList).mockImplementation(
      () => page([]),
    );
  });

  it("shows the lead their slot, saying it is the lead's", async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-lead',
          call_step_uuid: 'step-cr',
          is_per_offering: false,
          contributor_full_name: 'Lena Lead',
          can_fill: true,
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection
        proposal={proposal}
        workflowStates={[leadOnlyStep]}
      />,
    );

    const cards = await screen.findAllByTestId('step-contribution');
    expect(cards).toHaveLength(1);
    expect(
      screen.getByText('One contribution, written by the lead of the role.'),
    ).toBeInTheDocument();
  });

  it('shows a holder who is not the lead no slot', async () => {
    // The backend makes the second rapporteur no slot; a slot withdrawn from
    // an earlier lead before they submitted is no work either.
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-old',
          call_step_uuid: 'step-cr',
          is_per_offering: false,
          contributor_full_name: 'Sam Second',
          status: 'withdrawn',
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection
        proposal={proposal}
        workflowStates={[leadOnlyStep]}
      />,
    );

    await vi.waitFor(() =>
      expect(proposalProposalsContributionsList).toHaveBeenCalled(),
    );
    expect(screen.queryByTestId('step-contribution')).not.toBeInTheDocument();
  });
});

describe('StepContributionsSection on steps shown elsewhere', () => {
  beforeEach(() => {
    vi.mocked(proposalProposalsStepChecklistResponsesList).mockImplementation(
      () => page([]),
    );
  });

  const personStep = (overrides: Record<string, unknown>) =>
    ({
      call_step_uuid: 'step-x',
      step_name: 'Statement',
      status: 'completed',
      kind: 'applicant_action',
      outcome_set: 'submitted',
      input_step_uuids: [],
      checklist_status: { has_checklist: true },
      ...overrides,
    }) as any;

  const person = (overrides: Record<string, unknown>) =>
    slot({
      call_step_uuid: 'step-x',
      is_per_offering: false,
      contributor_full_name: 'Niels Bohr',
      ...overrides,
    });

  it('leaves out the applicant steps, shown on their own cards', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        person({ uuid: 'c-statement', status: 'submitted' }),
        person({
          uuid: 'c-response',
          call_step_uuid: 'step-response',
          status: 'submitted',
        }),
      ]),
    );
    renderWithProviders(
      <StepContributionsSection
        proposal={proposal}
        workflowStates={[
          personStep({}),
          personStep({
            call_step_uuid: 'step-response',
            step_name: 'Response to reviews',
            input_step_uuids: ['step-review'],
          }),
        ]}
      />,
    );
    await vi.waitFor(() =>
      expect(proposalProposalsContributionsList).toHaveBeenCalled(),
    );
    expect(
      screen.queryByText('Statement: contributions'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Response to reviews: contributions'),
    ).not.toBeInTheDocument();
  });

  it('leaves out reviews and slots taken out before any work', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        person({
          uuid: 'c-review',
          review_uuid: 'review-1',
          status: 'submitted',
        }),
        person({
          uuid: 'c-withdrawn',
          contributor_full_name: 'Barbara McClintock',
          status: 'withdrawn',
          submitted_at: null,
        }),
        person({
          uuid: 'c-done',
          contributor_full_name: 'John von Neumann',
          status: 'submitted',
          submitted_at: '2026-10-01T10:00:00Z',
        }),
      ]),
    );
    renderWithProviders(
      <StepContributionsSection
        proposal={proposal}
        workflowStates={[
          personStep({ kind: 'assessment', step_name: 'Individual report' }),
        ]}
      />,
    );
    const cards = await screen.findAllByTestId('step-contribution');
    expect(cards).toHaveLength(1);
    expect(within(cards[0]).getByText('John von Neumann')).toBeInTheDocument();
  });

  it('offers the delegate to accept or decline, and the holder to take it back', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-hpc',
          offering_name: 'HPC',
          delegate_uuid: 'user-tr',
          delegate_full_name: 'Tina Reviewer',
          can_accept: true,
          delegation_candidates: [],
        }),
        slot({
          uuid: 'c-gpu',
          offering_name: 'GPU',
          delegate_uuid: 'user-tr2',
          delegate_full_name: 'Tom Reviewer',
          can_delegate: true,
          delegation_candidates: [{ uuid: 'user-tr2', full_name: 'Tom' }],
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection proposal={proposal} workflowStates={[step]} />,
    );

    const cards = await screen.findAllByTestId('step-contribution');
    expect(within(cards[0]).getByText(/Handed to you/)).toBeInTheDocument();
    expect(
      within(cards[0]).getByRole('button', { name: /Accept/ }),
    ).toBeInTheDocument();
    expect(
      within(cards[0]).getByRole('button', { name: /Decline/ }),
    ).toBeInTheDocument();
    expect(
      within(cards[0]).queryByRole('button', { name: /Hand on/ }),
    ).not.toBeInTheDocument();

    expect(
      within(cards[1]).getByText(
        'Handed to Tom Reviewer, awaiting their answer',
      ),
    ).toBeInTheDocument();
    expect(
      within(cards[1]).getByRole('button', { name: /Take back/ }),
    ).toBeInTheDocument();
    expect(
      within(cards[1]).getByRole('button', { name: /Hand on/ }),
    ).toBeInTheDocument();
    expect(
      within(cards[1]).queryByRole('button', { name: /Accept/ }),
    ).not.toBeInTheDocument();
  });

  it('opens a contribution being revised on a completed step for its team', async () => {
    toggleRow.mockClear();
    vi.mocked(proposalProposalsContributionsList).mockImplementation(() =>
      page([
        slot({
          uuid: 'c-hpc',
          offering_name: 'HPC',
          can_fill: true,
          contributor_uuid: 'user-1',
          contributor_full_name: 'Ada Provider',
          due_at: '2027-01-13T10:00:00Z',
          reopening: {
            message: 'Confirm the memory per node.',
            reopened_at: '2026-12-23T10:00:00Z',
            is_being_revised: true,
          },
        }),
        slot({
          uuid: 'c-gpu',
          offering_name: 'GPU',
          can_fill: true,
          status: 'submitted',
        }),
      ]),
    );

    renderWithProviders(
      <StepContributionsSection
        proposal={proposal}
        workflowStates={[{ ...step, status: 'completed' }]}
      />,
    );

    const [revised, other] = await screen.findAllByTestId('step-contribution');
    expect(revised).toHaveTextContent('Confirm the memory per node.');
    expect(revised).not.toHaveTextContent('Submitted by Ada Provider');
    expect(within(revised).getByText('Being revised')).toBeInTheDocument();
    expect(within(revised).getByText('Changes requested')).toBeInTheDocument();
    expect(
      within(revised).getByRole('button', { name: /Submit contribution/ }),
    ).toBeInTheDocument();
    expect(
      within(other).queryByRole('button', { name: /Submit contribution/ }),
    ).not.toBeInTheDocument();
    // The table opens rows by their id, not by the row itself.
    expect(toggleRow.mock.calls).toEqual([['c-hpc']]);
  });
});
