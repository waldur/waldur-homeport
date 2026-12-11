import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  proposalProposalsChecklistRetrieve,
  proposalProposalsSubmitAnswers,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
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

describe('an answer the server refused on Save as draft', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const replaceState = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {});
    onTestFinished(() => replaceState.mockRestore());
  });

  // submit_answers refuses the first answer sent, keyed by its position.
  const refuseFirstAnswer = (message: string) => {
    const body = { 0: { non_field_errors: [message] } };
    vi.mocked(proposalProposalsSubmitAnswers).mockRejectedValue({
      ...body,
      data: body,
      status: 400,
    });
  };
  const listedQuestions = () =>
    within(screen.getByRole('navigation', { name: 'Before you can submit' }))
      .getAllByRole('button')
      .map((item) => item.textContent)
      .filter((text) => text.startsWith('Question'));

  it('counts as invalid, not answered, until it is edited', async () => {
    const user = userEvent.setup();
    refuseFirstAnswer('Too long.');
    renderWith([
      question('a', true),
      { ...question('d', true), existing_answer: { answer_data: 'yes' } },
    ]);
    await screen.findByText('1/2 required answered');
    await user.click(
      screen.getByRole('button', { name: /Compliance checklist/ }),
    );
    const answer = screen.getByRole('textbox', { name: 'Question a' });
    await user.type(answer, 'an answer');
    expect(screen.getByText('2/2 required answered')).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText('Too long.')).toBeInTheDocument();
    expect(screen.getByText('1/2 required answered')).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(0);
    expect(listedQuestions()).toEqual(['Question aInvalid answer']);

    await user.type(answer, ', shorter');

    expect(screen.queryByText('Too long.')).not.toBeInTheDocument();
    expect(screen.getByText('2/2 required answered')).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(1);
    expect(stillNeeded()).not.toContain('Question a');
  });

  it('counts a refused file as invalid until it is removed', async () => {
    const user = userEvent.setup();
    const message = 'Project plan (PDF): “plan.pdf” has 4 pages, limit 3.';
    refuseFirstAnswer(message);
    renderWith([
      {
        ...question('f', true),
        question_type: 'file',
        allowed_file_types: ['.pdf'],
      },
    ]);
    await screen.findByText('0/1 required answered');
    await user.upload(
      screen.getByLabelText('Upload files'),
      new File(['%PDF-1.4'], 'plan.pdf', { type: 'application/pdf' }),
    );
    expect(await screen.findByText('plan.pdf')).toBeInTheDocument();
    expect(screen.getByText('1/1 required answered')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByText('0/1 required answered')).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(0);
    expect(listedQuestions()).toEqual(['Question fInvalid answer']);

    await user.click(screen.getByRole('button', { name: 'Remove' }));

    // Left out now: missing, no longer invalid.
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(listedQuestions()).toEqual(['Question f']);
  });

  it('stays invalid when Submit is cancelled at its confirmation', async () => {
    const user = userEvent.setup();
    refuseFirstAnswer('Too long.');
    renderWith([
      question('a', false),
      { ...question('d', true), existing_answer: { answer_data: 'yes' } },
    ]);
    await screen.findByText('1/1 required answered');
    await user.click(
      screen.getByRole('button', { name: /Compliance checklist/ }),
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Question a' }),
      'an answer',
    );
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect(await screen.findByText('Too long.')).toBeInTheDocument();
    vi.mocked(useModal().confirm).mockRejectedValueOnce(new Error('cancelled'));

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(useModal().confirm).toHaveBeenCalled());
    expect(screen.getByText('Too long.')).toBeInTheDocument();
    expect(listedQuestions()).toEqual(['Question aInvalid answer']);
  });

  it('counts as invalid after a refused Submit too', async () => {
    const user = userEvent.setup();
    refuseFirstAnswer('Too long.');
    renderWith([
      question('a', true),
      { ...question('d', true), existing_answer: { answer_data: 'yes' } },
    ]);
    await screen.findByText('1/2 required answered');
    await user.click(
      screen.getByRole('button', { name: /Compliance checklist/ }),
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Question a' }),
      'an answer',
    );

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('Too long.')).toBeInTheDocument();
    expect(screen.getByText('1/2 required answered')).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(0);
    expect(listedQuestions()).toEqual(['Question aInvalid answer']);
  });
});
