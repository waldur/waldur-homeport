import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsChecklistRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ProposalSubmissionStep } from './ProposalSubmissionStep';

// The real steps, compliance header and sidebar; the other sections are
// stand-ins, so only the checklist decides what changes between the cases.
vi.mock('./ProposalDetailsOverviewStep', () => ({
  ProposalDetailsOverviewStep: () => null,
}));
vi.mock('./ProjectDetailsStep', () => ({ ProjectDetailsStep: () => null }));
vi.mock('./ProposalTeamStep', () => ({ ProposalTeamStep: () => null }));
vi.mock('./resource-requests-step/FormResourceRequestsStep', () => ({
  FormResourceRequestsStep: () => null,
}));
vi.mock('@/proposals/useProposalResourceRows', () => ({
  useProposalResourceRows: () => ({ data: undefined }),
}));
vi.mock('@/form/FloatingSubmitButton', () => ({
  FloatingSubmitButton: ({ label, errors }) => (
    <button type="submit" title={errors?.join(' ')}>
      {label}
    </button>
  ),
}));
// The Progress panel's entries, each findable by its step id.
vi.mock('@/navigation/ScrollSpyNav', () => ({
  ScrollSpyNav: ({ items }) => (
    <div data-testid="progress">
      {items.map((item) => (
        <div key={item.key} data-testid={`tab-${item.key}`}>
          {item.title}
        </div>
      ))}
    </div>
  ),
}));
vi.mock('@/form/TosNotification', () => ({ TosNotification: () => null }));
vi.mock('@/proposals/ProposalCostTotal', () => ({
  ProposalCostTotal: () => null,
}));

const proposal = {
  uuid: 'p1',
  call_uuid: 'c1',
  state: 'draft',
  name: 'Proposal',
  description: '',
  project_summary: '',
  science_fields: [],
  can_submit: { can_submit: true, error: null },
};

const question = (uuid: string, required: boolean) => ({
  uuid,
  description: `Question ${uuid}`,
  question_type: 'text_input',
  required,
  dependencies_info: null,
  existing_answer: null,
});

const renderWith = (questions) => {
  vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
    data: { questions },
  } as any);
  return renderWithProviders(
    <ProposalSubmissionStep proposal={proposal} refetch={vi.fn()} />,
  );
};

const ticksIn = (el: HTMLElement) =>
  within(el).queryAllByTestId('CheckCircleIcon');
// The checklist's tick in the Progress panel, and in its own header: the
// other sections render nothing, so any tick outside the panel is the
// checklist header's.
const progressTicks = () => ticksIn(screen.getByTestId('tab-step-compliance'));
const headerTicks = () =>
  screen.queryAllByTestId('CheckCircleIcon').length -
  ticksIn(screen.getByTestId('progress')).length;
const submitReasons = () =>
  screen.getByRole('button', { name: 'Submit' }).getAttribute('title') ?? '';

describe('a compliance checklist without required questions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('is optional: no tick, and it does not hold back submitting', async () => {
    renderWith([question('a', false), question('b', false)]);

    expect(
      await screen.findByText('Optional · 0/2 answered'),
    ).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(0);
    expect(headerTicks()).toBe(0);
    // The other sections stand in empty, so Submit is still refused, but not
    // for the checklist.
    expect(submitReasons()).toContain('Project details');
    expect(submitReasons()).not.toContain('Compliance checklist');
  });

  it('does not tick even with every question answered', async () => {
    renderWith([
      { ...question('a', false), existing_answer: { answer_data: 'yes' } },
    ]);

    expect(
      await screen.findByText('Optional · 1/1 answered'),
    ).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(0);
    expect(headerTicks()).toBe(0);
  });
});

describe('a compliance checklist with a required question', () => {
  beforeEach(() => vi.clearAllMocks());

  it('blocks submitting until the required question is answered', async () => {
    renderWith([question('a', true), question('b', false)]);

    expect(
      await screen.findByText('0/1 required answered'),
    ).toBeInTheDocument();
    expect(headerTicks()).toBe(0);
    expect(submitReasons()).toContain('Compliance checklist');
  });

  it('ticks once the required question is answered', async () => {
    renderWith([
      { ...question('a', true), existing_answer: { answer_data: 'yes' } },
      question('b', false),
    ]);

    expect(
      await screen.findByText('1/1 required answered'),
    ).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(1);
    expect(headerTicks()).toBe(1);
    expect(submitReasons()).not.toContain('Compliance checklist');
  });
});
