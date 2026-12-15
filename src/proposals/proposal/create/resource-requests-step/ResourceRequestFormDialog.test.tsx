import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { useForm } from 'react-final-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsResourcesPartialUpdate,
  proposalProposalsResourcesSet,
  proposalProposalsResourceSubmitAnswers,
  proposalPublicCallsOfferingRequestChecklistRetrieve,
} from 'waldur-js-client';

import { WizardForm } from 'waldur-wizard';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';

import { ResourceRequestFormDialog } from './ResourceRequestFormDialog';

// The offering and configuration pages are not under test: the first picks
// an offering whose call entry asks questions of each request.
const askingOffering = {
  uuid: 'ro-1',
  offering_name: 'HPC',
  request_checklist: 'form-1',
};

vi.mock('./ResourceRequestWizardFormFirstPage', () => ({
  ResourceRequestWizardFormFirstPage: (props) => {
    const form = useForm();
    useEffect(() => {
      form.change('offering', askingOffering);
    }, [form]);
    return <WizardForm {...props}>first</WizardForm>;
  },
}));
vi.mock('./ResourceRequestWizardFormSecondPage', () => ({
  ResourceRequestWizardFormSecondPage: (props) => (
    <WizardForm {...props}>second</WizardForm>
  ),
}));

const proposal = { uuid: 'p1', call_uuid: 'call-1', call_name: 'Call' };
const created = { uuid: 'new-1', requested_offering: askingOffering };

const renderDialog = () => {
  const refetch = vi.fn();
  renderWithProviders(
    <ResourceRequestFormDialog
      resolve={{ proposal: proposal as any, refetch }}
    />,
  );
  return { refetch };
};

const goToDetails = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
  await screen.findByText('second');
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByText('Partition');
};

describe('ResourceRequestFormDialog request questions', () => {
  const { closeDialog } = useModal() as any;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(
      proposalPublicCallsOfferingRequestChecklistRetrieve,
    ).mockResolvedValue({
      data: {
        checklist: { uuid: 'form-1', name: 'Partition details' },
        completion: null,
        questions: [
          {
            uuid: 'q1',
            description: 'Partition',
            question_type: 'text_input',
            required: true,
            order: 1,
            existing_answer: null,
          },
        ],
      },
    } as any);
    vi.mocked(proposalProposalsResourcesSet).mockResolvedValue({
      data: created,
    } as any);
    vi.mocked(proposalProposalsResourcesPartialUpdate).mockResolvedValue({
      data: created,
    } as any);
  });

  it('asks the offering questions before the request is made, and saves both', async () => {
    vi.mocked(proposalProposalsResourceSubmitAnswers).mockResolvedValue(
      {} as any,
    );
    renderDialog();

    await goToDetails();
    await userEvent.type(screen.getByRole('textbox'), 'gpu');
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(closeDialog).toHaveBeenCalled());
    expect(proposalProposalsResourcesSet).toHaveBeenCalledTimes(1);
    expect(proposalProposalsResourceSubmitAnswers).toHaveBeenCalledWith({
      path: { uuid: 'p1', obj_uuid: 'new-1' },
      body: [{ question_uuid: 'q1', answer_data: 'gpu' }],
    });
  });

  it('stays on the refused answers, and saves the created request again', async () => {
    vi.mocked(proposalProposalsResourceSubmitAnswers)
      .mockRejectedValueOnce({ data: { 0: ['Not a known partition.'] } })
      .mockResolvedValueOnce({} as any);
    const { refetch } = renderDialog();

    await goToDetails();
    await userEvent.type(screen.getByRole('textbox'), 'gpu');
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));

    // The request is saved and listed; the dialog edits it now.
    expect(
      await screen.findByText('Not a known partition.'),
    ).toBeInTheDocument();
    expect(closeDialog).not.toHaveBeenCalled();
    expect(refetch).toHaveBeenCalled();
    expect(screen.getByText('Edit resource request')).toBeInTheDocument();

    await userEvent.clear(screen.getByRole('textbox'));
    await userEvent.type(screen.getByRole('textbox'), 'cpu');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(closeDialog).toHaveBeenCalled());
    // No second request: the one created is updated.
    expect(proposalProposalsResourcesSet).toHaveBeenCalledTimes(1);
    expect(proposalProposalsResourcesPartialUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ path: { uuid: 'p1', obj_uuid: 'new-1' } }),
    );
    expect(proposalProposalsResourceSubmitAnswers).toHaveBeenLastCalledWith({
      path: { uuid: 'p1', obj_uuid: 'new-1' },
      body: [{ question_uuid: 'q1', answer_data: 'cpu' }],
    });
  });
});
