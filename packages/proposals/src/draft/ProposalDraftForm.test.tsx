import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Field } from 'react-final-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Proposal,
  proposalProposalsSubmit,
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
