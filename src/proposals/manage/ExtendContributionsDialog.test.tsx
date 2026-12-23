import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsContributionsList,
  proposalProtectedCallsExtendContributions,
  proposalProtectedCallsWorkflowStepsList,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ExtendContributionsDialog } from './ExtendContributionsDialog';

const proposals = [
  { uuid: 'p1', name: 'Lattice QCD' },
  { uuid: 'p2', name: 'Climate model' },
];

const steps = [
  { uuid: 'step-reports', kind: 'assessment' },
  { uuid: 'step-applicant', kind: 'applicant_action' },
];

const contribution = (values: Record<string, unknown>) => ({
  call_step_uuid: 'step-reports',
  step_name: 'Individual reports',
  is_per_offering: false,
  status: 'pending',
  due_at: '2099-01-10T12:00:00Z',
  step_deadline: '2099-01-10T12:00:00Z',
  ...values,
});

const byProposal: Record<string, any[]> = {
  p1: [
    contribution({
      uuid: 'c1',
      contributor_uuid: 'ann',
      contributor_full_name: 'Ann Smith',
    }),
    contribution({
      uuid: 'c2',
      contributor_uuid: 'bob',
      contributor_full_name: 'Bob Jones',
    }),
  ],
  p2: [
    contribution({
      uuid: 'c3',
      contributor_uuid: 'ann',
      contributor_full_name: 'Ann Smith',
    }),
    contribution({
      uuid: 'c4',
      contributor_uuid: 'cat',
      contributor_full_name: 'Cat Brown',
      status: 'submitted',
    }),
  ],
};

const render = (refetch = vi.fn(), selected = proposals) =>
  renderWithProviders(
    <ExtendContributionsDialog
      resolve={{ callUuid: 'call-1', proposals: selected, refetch }}
    />,
  );

const chooseAnn = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('combobox'));
  await user.click(await screen.findByText('Ann Smith'));
};

const typeDeadline = async (
  user: ReturnType<typeof userEvent.setup>,
  value: string,
) => {
  const input = screen.getByPlaceholderText('Select date and time...');
  await user.type(input, value);
  // Closing the calendar is the field's blur, so its error shows.
  await user.keyboard('{Escape}');
};

describe('ExtendContributionsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsContributionsList).mockImplementation(
      ({ path }: any) =>
        Promise.resolve({ data: byProposal[path.uuid] }) as any,
    );
    vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
      data: steps,
    } as any);
  });

  it('extends only the chosen evaluator and lists what was refused', async () => {
    const extend = vi.mocked(proposalProtectedCallsExtendContributions);
    extend.mockResolvedValue({
      data: {
        extended_count: 1,
        refused_count: 1,
        results: [
          {
            contribution_uuid: 'c1',
            status: 'extended',
            detail: '',
            proposal_name: 'Lattice QCD',
          },
          {
            contribution_uuid: 'c3',
            status: 'refused',
            detail: 'The contribution is already due then.',
            proposal_name: 'Climate model',
          },
        ],
      },
    } as any);
    const refetch = vi.fn();
    render(refetch);
    const user = userEvent.setup();
    await chooseAnn(user);
    const listed = screen.getByTestId('extended-contributions');
    expect(within(listed).getByText('Lattice QCD')).toBeInTheDocument();
    expect(within(listed).getByText('Climate model')).toBeInTheDocument();

    await typeDeadline(user, '2099-01-20 10:00');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(extend).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { uuid: 'call-1' },
          body: {
            contribution_uuids: ['c1', 'c3'],
            due_at: new Date(2099, 0, 20, 10, 0).toISOString(),
          },
        }),
      ),
    );
    expect(await screen.findByText('Extended: 1')).toBeInTheDocument();
    const refused = screen.getByTestId('refused-contributions');
    expect(refused).toHaveTextContent('Climate model');
    expect(refused).toHaveTextContent('The contribution is already due then.');
    expect(refused).not.toHaveTextContent('Lattice QCD');
    expect(refetch).toHaveBeenCalled();
  });

  it('refuses a date no later than the step deadline', async () => {
    render();
    const user = userEvent.setup();
    await chooseAnn(user);
    await typeDeadline(user, '2099-01-05 10:00');

    expect(
      await screen.findByText(
        'New deadline must be later than the step deadline.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('offers only evaluators with open work', async () => {
    render();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('combobox'));
    expect(await screen.findByText('Bob Jones')).toBeInTheDocument();
    expect(screen.queryByText('Cat Brown')).not.toBeInTheDocument();
  });

  it('does not offer an applicant step as an evaluator', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(
      ({ path }: any) =>
        Promise.resolve({
          data: [
            ...byProposal[path.uuid],
            contribution({
              uuid: `applicant-${path.uuid}`,
              call_step_uuid: 'step-applicant',
              step_name: 'Revise proposal',
              contributor_uuid: 'dan',
              contributor_full_name: 'Dan Applicant',
            }),
          ],
        }) as any,
    );
    render();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('combobox'));
    expect(await screen.findByText('Ann Smith')).toBeInTheDocument();
    expect(screen.queryByText('Dan Applicant')).not.toBeInTheDocument();
    expect(proposalProtectedCallsWorkflowStepsList).toHaveBeenCalledWith({
      path: { uuid: 'call-1' },
    });
  });

  it('refuses an evaluator with more contributions than one request takes', async () => {
    vi.mocked(proposalProposalsContributionsList).mockImplementation(
      ({ path }: any) =>
        Promise.resolve({
          data: Array.from({ length: 101 }, (_, i) =>
            contribution({
              uuid: `${path.uuid}-${i}`,
              contributor_uuid: 'ann',
              contributor_full_name: 'Ann Smith',
            }),
          ),
        }) as any,
    );
    render();
    const user = userEvent.setup();
    // The only evaluator is chosen already.
    const overCap = await screen.findByTestId('over-cap');
    await typeDeadline(user, '2099-01-20 10:00');

    expect(overCap).toHaveTextContent(
      'Ann Smith has 202 contributions on the selected proposals; at most 200 are extended at once.',
    );
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('says when nothing can be extended', async () => {
    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [],
    } as any);
    render();
    expect(
      await screen.findByText(
        'None of the selected proposals has an open contribution with a deadline.',
      ),
    ).toBeInTheDocument();
  });

  it('reads nothing for a selection over the limit', () => {
    render(
      vi.fn(),
      Array.from({ length: 201 }, (_, i) => ({ uuid: `p${i}`, name: 'P' })),
    );
    expect(screen.getByText(/at most 200 proposals/)).toBeInTheDocument();
    expect(proposalProposalsContributionsList).not.toHaveBeenCalled();
  });

  it('offers to try again when the contributions cannot be read', async () => {
    vi.mocked(proposalProposalsContributionsList).mockRejectedValueOnce(
      new Error('down'),
    );
    render();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('combobox')).toBeInTheDocument();
  });
});
