import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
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
// What the sidebar lists under "Before you can submit", which the Submit
// tooltip points to.
const stillNeeded = () =>
  screen.queryByTestId('missing-answers')?.textContent ?? '';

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
    expect(submitReasons()).toContain('Before you can submit');
    expect(stillNeeded()).toContain('Project details');
    expect(stillNeeded()).not.toContain('Compliance checklist');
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
    expect(submitReasons()).toContain('Before you can submit');
    // Listed by its question rather than as a section.
    expect(stillNeeded()).toContain('Question a');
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

describe('the missing answers under Submit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The open sections are mirrored into the URL, which the test page's
    // history does not take.
    const replaceState = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {});
    onTestFinished(() => replaceState.mockRestore());
  });

  const missingList = () =>
    screen.getByRole('navigation', { name: 'Before you can submit' });
  // The questions listed, after the sections the stand-ins leave incomplete.
  const listedQuestions = () =>
    within(missingList())
      .getAllByRole('button')
      .map((item) => item.textContent)
      .filter((text) => text.startsWith('Question'));

  it('names each required question left unanswered', async () => {
    renderWith([
      question('a', true),
      question('b', false),
      { ...question('c', true), existing_answer: { answer_data: 'yes' } },
      question('d', true),
    ]);

    await screen.findByText('1/3 required answered');
    expect(listedQuestions()).toEqual(['Question a', 'Question d']);
  });

  it('opens the checklist and puts the focus on the question picked', async () => {
    const user = userEvent.setup();
    renderWith([question('a', true), question('d', true)]);
    await screen.findByText('0/2 required answered');

    await user.click(
      within(missingList()).getByRole('button', { name: 'Question d' }),
    );

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Question d' })).toHaveFocus(),
    );
    expect(
      screen.getByRole('button', { name: /Compliance checklist/ }),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('drops a question from the list once it is answered', async () => {
    const user = userEvent.setup();
    renderWith([question('a', true), question('d', true)]);
    await screen.findByText('0/2 required answered');
    await user.click(
      within(missingList()).getByRole('button', { name: 'Question a' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Question a' })).toHaveFocus(),
    );

    await user.keyboard('an answer');

    expect(listedQuestions()).toEqual(['Question d']);
  });

  it('keeps listing an answer the field refuses, marked invalid', async () => {
    const user = userEvent.setup();
    renderWith([
      { ...question('a', true), question_type: 'number', max_value: 5 },
      question('d', true),
    ]);
    await screen.findByText('0/2 required answered');
    await user.click(
      within(missingList()).getByRole('button', { name: 'Question a' }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('spinbutton', { name: 'Question a' }),
      ).toHaveFocus(),
    );

    await user.keyboard('12');

    expect(listedQuestions()).toEqual([
      'Question aInvalid answer',
      'Question d',
    ]);
  });
});
