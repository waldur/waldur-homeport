import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsResourceChecklistRetrieve,
  proposalProposalsResourceSubmitAnswers,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';

import { RequestAnswersDialog } from './RequestAnswersDialog';

const checklist = (answer: unknown) => ({
  checklist: { uuid: 'form-1', name: 'Partition details' },
  questions: [
    {
      uuid: 'q1',
      description: 'Partition',
      question_type: 'text_input',
      required: true,
      order: 1,
      existing_answer: answer === undefined ? null : { answer_data: answer },
    },
  ],
});

const renderDialog = () => {
  const refetch = vi.fn();
  renderWithProviders(
    <RequestAnswersDialog
      resolve={{
        proposalUuid: 'p1',
        requestUuid: 'r1',
        offeringName: 'HPC',
        refetch,
      }}
    />,
  );
  return { refetch };
};

describe('RequestAnswersDialog', () => {
  const { closeDialog } = useModal() as any;
  beforeEach(() => vi.clearAllMocks());

  it('answers the questions of a request made from a template', async () => {
    vi.mocked(proposalProposalsResourceChecklistRetrieve).mockResolvedValue({
      data: checklist(undefined),
    } as any);
    vi.mocked(proposalProposalsResourceSubmitAnswers).mockResolvedValue(
      {} as any,
    );
    const { refetch } = renderDialog();

    expect(await screen.findByText('Partition')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await userEvent.type(screen.getByRole('textbox'), 'gpu');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(closeDialog).toHaveBeenCalled());
    expect(proposalProposalsResourceSubmitAnswers).toHaveBeenCalledWith({
      path: { uuid: 'p1', obj_uuid: 'r1' },
      body: [{ question_uuid: 'q1', answer_data: 'gpu' }],
    });
    expect(refetch).toHaveBeenCalled();
  });

  it('starts from the saved answers and shows a refusal under them', async () => {
    vi.mocked(proposalProposalsResourceChecklistRetrieve).mockResolvedValue({
      data: checklist('cpu'),
    } as any);
    vi.mocked(proposalProposalsResourceSubmitAnswers).mockRejectedValue({
      data: [{ non_field_errors: ['Not a known partition.'] }],
    });
    renderDialog();

    expect(await screen.findByDisplayValue('cpu')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox'), '2');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('Not a known partition.'),
    ).toBeInTheDocument();
    expect(closeDialog).not.toHaveBeenCalled();
  });
});
