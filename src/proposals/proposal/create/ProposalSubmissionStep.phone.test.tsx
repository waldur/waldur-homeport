import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsChecklistRetrieve,
  proposalProposalsSubmitAnswers,
  proposalProposalsUpdateProjectDetails,
} from 'waldur-js-client';

import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { ProposalSubmissionStep } from './ProposalSubmissionStep';

// The real checklist section and sidebar; the other sections are stand-ins.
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
  FloatingSubmitButton: ({ label, errors, disabled }) => (
    <button type="submit" title={errors?.join(' ')} disabled={disabled}>
      {label}
    </button>
  ),
}));
vi.mock('@/form/TosNotification', () => ({ TosNotification: () => null }));
vi.mock('@/proposals/ProposalCostTotal', () => ({
  ProposalCostTotal: () => null,
}));
// Every section reads as open: jsdom does not rewrite the URL they open in.
vi.mock('@/core/useAccordionUrlState', () => ({
  useAccordionUrlState: () => ({
    isPanelOpen: () => true,
    togglePanel: vi.fn(),
  }),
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

const phone = (answer: string | null) => ({
  uuid: 'phone',
  description: 'Contact phone',
  question_type: 'phone_number',
  required: true,
  dependencies_info: null,
  existing_answer: answer === null ? null : { answer_data: answer },
});

const text = {
  uuid: 'text',
  description: 'Outcomes',
  question_type: 'text_input',
  required: false,
  dependencies_info: null,
  existing_answer: null,
};

const renderWith = (questions) => {
  vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
    data: { questions },
  } as any);
  return renderWithProviders(
    <ProposalSubmissionStep proposal={proposal} refetch={vi.fn()} />,
  );
};

const submitButton = () => screen.getByRole('button', { name: 'Submit' });
const draftButton = () => screen.getByRole('button', { name: 'Save as draft' });

describe('a phone number answer saved before numbers were checked', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
      {} as any,
    );
    vi.mocked(proposalProposalsSubmitAnswers).mockResolvedValue({} as any);
  });

  it('is flagged with a hint on load and holds back submitting', async () => {
    renderWith([phone('040-123 4567'), text]);

    expect(
      await screen.findByText(
        'Enter this number with its country code to submit.',
      ),
    ).toBeInTheDocument();
    // A hint, not an error.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await waitFor(() => expect(submitButton()).toBeDisabled());
    // The number is listed under Submit as an invalid answer, and the
    // button's reason points there.
    expect(submitButton().getAttribute('title')).toContain(
      'Complete what is listed under "Before you can submit".',
    );
    expect(screen.getByTestId('missing-answers')).toHaveTextContent(
      'Invalid answer',
    );
  });
});

describe('a phone number changed to an invalid one', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
      {} as any,
    );
    vi.mocked(proposalProposalsSubmitAnswers).mockResolvedValue({} as any);
  });

  it('does not hold back a draft: the rest is saved, the number is not', async () => {
    renderWith([phone('+3725551234'), text]);
    const number = await screen.findByRole('textbox', {
      name: 'Contact phone',
    });
    await userEvent.clear(number);
    await userEvent.type(number, '12');
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Outcomes' }),
      'Results',
    );

    expect(
      await screen.findByText(
        'Enter a valid phone number: 8 to 15 digits including the country code.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId('phone-not-saved')).toHaveTextContent(
      "Not saved until it's a valid number.",
    );
    expect(submitButton()).toBeDisabled();
    expect(draftButton()).toBeEnabled();

    await userEvent.click(draftButton());
    await waitFor(() =>
      expect(proposalProposalsSubmitAnswers).toHaveBeenCalledTimes(1),
    );
    // The server keeps the number it holds.
    expect(
      vi.mocked(proposalProposalsSubmitAnswers).mock.calls[0][0].body,
    ).toEqual(
      expect.arrayContaining([
        { question_uuid: 'phone', answer_data: '+3725551234' },
        { question_uuid: 'text', answer_data: 'Results' },
      ]),
    );
    // And the number typed is still there, unsaved, for the applicant.
    expect(number).toHaveValue('12');
    // The toast says what was not saved, instead of a plain success.
    const { showRedirectMessage, showSuccess } = useNotify();
    await waitFor(() =>
      expect(showRedirectMessage).toHaveBeenCalledWith(
        expect.stringMatching(/saved, except:$/),
        'Contact phone (not a valid number).',
      ),
    );
    expect(showSuccess).not.toHaveBeenCalled();
  });
});
