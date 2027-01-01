import { renderWithProviders } from '@/test/harness';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Field } from 'react-final-form';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Proposal,
  proposalProposalsChecklistRetrieve,
  proposalProposalsRetrieve,
  proposalProposalsSubmit,
  proposalProposalsSubmitAnswers,
  proposalProposalsUpdateProjectDetails,
} from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import { ProposalSidebarProps } from '../applicationForm/ProposalSidebar';

import { ProposalDraftForm, ProposalDraftFormProps } from './ProposalDraftForm';

const Box = ({ children }: { children?: React.ReactNode }) => (
  <div>{children}</div>
);
const Sidebar = (props: Partial<ProposalSidebarProps>) => (
  <>
    <button type="submit">Submit</button>
    <button type="button" onClick={props.saveAsDraft}>
      Save as draft
    </button>
    {props.saveStatus}
    {props.deleteAction}
  </>
);
const createSteps = () => [
  {
    id: 'step-project',
    label: 'Project details',
    component: () => <Field name="name" component="input" aria-label="Name" />,
  },
];

const proposal = {
  uuid: 'p1',
  call_uuid: 'c1',
  state: 'draft',
  name: 'Proposal',
  science_fields: [],
  can_submit: { can_submit: true, error: null },
} as unknown as Proposal;

const release = vi.fn();
const block = vi.fn(() => release);

const renderForm = (props: Partial<ProposalDraftFormProps> = {}) => {
  const onSubmitted = vi.fn();
  renderWithProviders(
    <ProposalDraftForm
      proposal={proposal}
      refetch={vi.fn()}
      scienceDomainsEnabled={false}
      createSteps={createSteps}
      cardComponent={() => null}
      Layout={{ Container: Box, Body: Box, Sidebar: Box }}
      Sidebar={Sidebar}
      block={block}
      onSubmitted={onSubmitted}
      deleteAction={<span>Delete draft</span>}
      {...props}
    />,
  );
  return { onSubmitted };
};

describe('ProposalDraftForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
      {} as any,
    );
    vi.mocked(proposalProposalsSubmit).mockResolvedValue({} as any);
    vi.mocked(useModal().confirm).mockResolvedValue(undefined);
  });

  it('asks the page to leave once the proposal is submitted', async () => {
    const { onSubmitted } = renderForm();
    await userEvent.click(screen.getByText('Submit'));
    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    expect(proposalProposalsSubmit).toHaveBeenCalledTimes(1);
  });

  it('has the router ask while a change is unsaved', async () => {
    renderForm();
    expect(block).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Name'), '!');
    expect(block).toHaveBeenCalled();
  });

  it('saves for the applicant only once confirmed', async () => {
    const confirmChange = vi.fn().mockResolvedValue(false);
    renderForm({ changeNote: 'Recorded with your name.', confirmChange });
    expect(screen.getByTestId('editing-for-applicant')).toHaveTextContent(
      'Recorded with your name.',
    );
    await userEvent.click(screen.getByText('Save as draft'));
    expect(confirmChange).toHaveBeenCalledTimes(1);
    expect(proposalProposalsUpdateProjectDetails).not.toHaveBeenCalled();
  });

  it('offers deleting to whoever may submit', () => {
    renderForm({ canSubmitProposal: false });
    expect(screen.queryByText('Delete draft')).not.toBeInTheDocument();
  });
});

describe('ProposalDraftForm saving by itself', () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const saveDetails = vi.mocked(proposalProposalsUpdateProjectDetails);
  const saveAnswers = vi.mocked(proposalProposalsSubmitAnswers);
  const sentDetails = () => saveDetails.mock.calls.map(([{ body }]) => body);
  const sentAnswers = () => saveAnswers.mock.calls.map(([{ body }]) => body);
  /** What the server holds: read back after each save. */
  let stored: any;
  let answer: any;

  const steps = () => [
    {
      id: 'step-project',
      label: 'Project details',
      component: () => (
        <>
          <Field name="name" component="input" aria-label="Name" />
          <Field
            name="project_summary"
            component="input"
            aria-label="Summary"
          />
          <Field name="compliance_q1" component="input" aria-label="Aims" />
        </>
      ),
    },
  ];

  const Page = (props: Partial<ProposalDraftFormProps>) => {
    const { data, refetch } = useQuery({
      queryKey: ['Proposal', 'p1'],
      queryFn: () =>
        proposalProposalsRetrieve({ path: { uuid: 'p1' } }).then(
          (response) => response.data,
        ),
    });
    return data ? (
      <ProposalDraftForm
        proposal={data}
        refetch={refetch}
        scienceDomainsEnabled={false}
        createSteps={steps}
        cardComponent={() => null}
        Layout={{ Container: Box, Body: Box, Sidebar: Box }}
        Sidebar={Sidebar}
        block={block}
        onSubmitted={vi.fn()}
        autosave
        {...props}
      />
    ) : null;
  };

  const open = async (props: Partial<ProposalDraftFormProps> = {}) => {
    const page = renderWithProviders(<Page {...props} />);
    await screen.findByDisplayValue('Aims as saved');
    return page;
  };
  const pause = (ms = 2_100) => act(() => vi.advanceTimersByTimeAsync(ms));
  const conflict = (conflicts: object[]) => ({
    status: 409,
    data: { detail: 'Changed.', conflicts },
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    stored = { ...proposal, name: 'Title', project_summary: 'Old' };
    answer = { answer_data: 'Aims as saved', modified: 't1' };
    vi.mocked(proposalProposalsRetrieve).mockImplementation((() =>
      Promise.resolve({ data: { ...stored } })) as any);
    vi.mocked(proposalProposalsChecklistRetrieve).mockImplementation((() =>
      Promise.resolve({
        data: {
          questions: [
            {
              uuid: 'q1',
              question_type: 'text_input',
              description: 'Aims',
              existing_answer: answer,
            },
          ],
        },
      })) as any);
    saveDetails.mockImplementation((({ body }: any) => {
      const { expected: _expected, ...details } = body;
      stored = { ...stored, ...details };
      return Promise.resolve({});
    }) as any);
    let version = 1;
    saveAnswers.mockImplementation((({ body }: any) => {
      answer = { answer_data: body[0].answer_data, modified: `t${++version}` };
      return Promise.resolve({
        data: { answers: [{ question_uuid: 'q1', modified: answer.modified }] },
      });
    }) as any);
    vi.mocked(proposalProposalsSubmit).mockResolvedValue({} as any);
    vi.mocked(useModal().confirm).mockResolvedValue(undefined);
  });
  afterEach(() => vi.useRealTimers());

  it('saves only what changed, each save from the one before', async () => {
    await open();
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    await user.type(screen.getByLabelText('Name'), ' A');
    expect(screen.getByRole('status')).toHaveTextContent('Not saved yet');
    expect(saveDetails).not.toHaveBeenCalled();
    await pause();
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved$/);
    await user.type(screen.getByLabelText('Name'), 'B');
    await user.type(screen.getByLabelText('Aims'), '!');
    await pause();
    await user.type(screen.getByLabelText('Aims'), '?');
    await pause();
    expect(sentDetails()).toEqual([
      { name: 'Title A', expected: { name: 'Title' } },
      { name: 'Title AB', expected: { name: 'Title A' } },
    ]);
    expect(sentAnswers()).toEqual([
      [
        {
          question_uuid: 'q1',
          answer_data: 'Aims as saved!',
          expected_modified: 't1',
        },
      ],
      [
        {
          question_uuid: 'q1',
          answer_data: 'Aims as saved!?',
          expected_modified: 't2',
        },
      ],
    ]);
    await pause(60_000);
    expect(saveDetails).toHaveBeenCalledTimes(2);
  });

  it('keeps what is typed while it saves, and saves it next', async () => {
    let done: (value: unknown) => void;
    saveDetails.mockImplementationOnce(
      (() => new Promise((resolve) => (done = resolve))) as any,
    );
    await open();
    await user.type(screen.getByLabelText('Name'), ' A');
    await pause();
    expect(screen.getByRole('status')).toHaveTextContent('Saving…');
    await user.type(screen.getByLabelText('Name'), 'B');
    stored = { ...stored, name: 'Title A' };
    await act(async () => {
      done({});
      await Promise.resolve();
    });
    await pause();
    expect(screen.getByLabelText('Name')).toHaveValue('Title AB');
    expect(sentDetails()[1]).toEqual({
      name: 'Title AB',
      expected: { name: 'Title A' },
    });
  });

  it('tries again after a failure, and never says it is saved', async () => {
    saveDetails.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await open();
    await user.type(screen.getByLabelText('Name'), '!');
    await pause();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Not saved. Trying again…',
    );
    await pause(5_100);
    expect(saveDetails).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved$/);
  });

  it('does not send a refused value again until it is edited', async () => {
    saveDetails.mockRejectedValueOnce({
      status: 400,
      data: { name: ['Not like that.'] },
    });
    await open();
    await user.type(screen.getByLabelText('Name'), '!');
    await user.type(screen.getByLabelText('Aims'), '!');
    await pause();
    expect(saveAnswers).toHaveBeenCalledTimes(1);
    await pause(60_000);
    expect(saveDetails).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Saved, except the fields marked as invalid.',
    );
    await user.type(screen.getByLabelText('Name'), '?');
    await pause();
    expect(saveDetails).toHaveBeenCalledTimes(2);
  });

  it('does not send an emptied title', async () => {
    await open();
    await user.clear(screen.getByLabelText('Name'));
    await pause();
    expect(saveDetails).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved, except/);
  });

  it('clears no answer that loads after Save as draft is pressed', async () => {
    let load: () => void;
    const answers = vi
      .mocked(proposalProposalsChecklistRetrieve)
      .getMockImplementation() as any;
    vi.mocked(proposalProposalsChecklistRetrieve).mockImplementationOnce(
      (() =>
        new Promise((resolve) => {
          load = () => resolve(answers());
        })) as any,
    );
    let saved: (value: unknown) => void;
    saveDetails.mockImplementationOnce(
      (() => new Promise((resolve) => (saved = resolve))) as any,
    );
    renderWithProviders(<Page />);
    await user.type(await screen.findByLabelText('Name'), '!');
    await user.click(screen.getByText('Save as draft'));
    await act(async () => {
      load();
      await vi.advanceTimersByTimeAsync(50);
    });
    await act(async () => {
      saved({});
      await vi.advanceTimersByTimeAsync(50);
    });
    await pause();
    expect(screen.getByLabelText('Aims')).toHaveValue('Aims as saved');
    expect(saveAnswers).not.toHaveBeenCalled();
  });

  it('sends nothing of a field someone else saved while it saves', async () => {
    let saved: (value: unknown) => void;
    saveDetails.mockImplementationOnce(
      (() => new Promise((resolve) => (saved = resolve))) as any,
    );
    const client = { current: undefined as any };
    const Client = () => {
      client.current = useQueryClient();
      return null;
    };
    renderWithProviders(
      <>
        <Page />
        <Client />
      </>,
    );
    await screen.findByDisplayValue('Aims as saved');
    await user.type(screen.getByLabelText('Name'), '!');
    await pause();
    answer = { answer_data: 'Theirs', modified: 't9' };
    await act(async () => {
      await client.current.refetchQueries({ queryKey: ['ProposalChecklist'] });
    });
    expect(await screen.findByDisplayValue('Theirs')).toBeInTheDocument();
    await act(async () => {
      saved({});
      await vi.advanceTimersByTimeAsync(50);
    });
    await pause();
    expect(saveAnswers).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Aims')).toHaveValue('Theirs');
  });

  it('saves a text and an answer emptied', async () => {
    await open();
    await user.clear(screen.getByLabelText('Summary'));
    await user.clear(screen.getByLabelText('Aims'));
    await pause();
    expect(stored.project_summary).toBe('');
    expect(sentAnswers()[0][0].answer_data).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved$/);
  });

  it('asks again after a reload, and replaces nothing until then', async () => {
    window.sessionStorage.clear();
    const { unmount } = await open({ keepInTab: 'draft' });
    stored = { ...stored, project_summary: 'Theirs' };
    saveDetails.mockRejectedValue(
      conflict([{ field: 'project_summary', value: 'Theirs' }]),
    );
    await user.type(screen.getByLabelText('Summary'), ' mine');
    await user.type(screen.getByLabelText('Aims'), '!');
    await pause();
    expect(screen.getByTestId('save-conflicts')).toBeInTheDocument();
    await pause();
    unmount();
    saveDetails.mockClear();
    renderWithProviders(<Page keepInTab="draft" />);
    expect(await screen.findByDisplayValue('Old mine')).toBeInTheDocument();
    await pause();
    expect(sentDetails()).toEqual([
      { project_summary: 'Old mine', expected: { project_summary: 'Old' } },
    ]);
    expect(screen.getByTestId('save-conflicts')).toBeInTheDocument();
  });

  describe('when someone else saved the same field', () => {
    const theirs = { answer_data: 'Theirs', modified: 't9', user_name: 'Ann' };
    const clash = async () => {
      await open();
      answer = theirs;
      saveAnswers.mockRejectedValueOnce(
        conflict([{ question_uuid: 'q1', existing_answer: theirs }]),
      );
      await user.type(screen.getByLabelText('Aims'), '!');
      await user.type(screen.getByLabelText('Name'), '!');
      await pause();
    };

    it('shows both, and saves the rest', async () => {
      await clash();
      expect(screen.getByText(/Ann changed “Aims”/)).toBeInTheDocument();
      expect(
        screen.getByRole('region', { name: 'Your version' }),
      ).toHaveTextContent('Aims as saved!');
      expect(
        screen.getByRole('region', { name: 'Saved version' }),
      ).toHaveTextContent('Theirs');
      expect(screen.getByLabelText('Aims')).toHaveValue('Aims as saved!');
      expect(stored.name).toBe('Title!');
      expect(screen.getByRole('status')).toHaveTextContent(/^Not saved:/);
      await pause(60_000);
      expect(saveAnswers).toHaveBeenCalledTimes(1);
    });

    it('saves mine over theirs once picked', async () => {
      await clash();
      await user.click(screen.getByText('Keep mine'));
      await pause();
      expect(sentAnswers()[1]).toEqual([
        {
          question_uuid: 'q1',
          answer_data: 'Aims as saved!',
          expected_modified: 't9',
        },
      ]);
      expect(screen.getByRole('status')).toHaveTextContent(/^Saved$/);
    });

    it('takes theirs once picked', async () => {
      await clash();
      await user.click(screen.getByText('Use the saved one'));
      await pause();
      expect(screen.getByLabelText('Aims')).toHaveValue('Theirs');
      expect(saveAnswers).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('status')).toHaveTextContent(/^Saved$/);
    });

    it('does not submit before one is picked', async () => {
      await clash();
      await user.click(screen.getByText('Submit'));
      await pause();
      expect(proposalProposalsSubmit).not.toHaveBeenCalled();
      await user.click(screen.getByText('Use the saved one'));
      await user.click(screen.getByText('Submit'));
      await pause();
      expect(proposalProposalsSubmit).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    ['in the portal', { autosave: false }, {}],
    ['for someone acting for the applicant', { changeNote: 'Noted.' }, {}],
    [
      'for changes asked for after submission',
      {},
      {
        state: 'in_review',
        open_change_requests: [{ uuid: 'r1', unlocked_parts: ['field:name'] }],
      },
    ],
  ])('does not run %s', async (_where, props, state) => {
    stored = { ...stored, ...state };
    await open(props);
    await user.type(screen.getByLabelText('Name'), '!');
    await pause(60_000);
    expect(saveDetails).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
