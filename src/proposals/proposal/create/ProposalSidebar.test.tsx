import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { ProposalSidebar } from './ProposalSidebar';

vi.mock('@/form/FloatingSubmitButton', () => ({
  FloatingSubmitButton: ({ label }) => <button type="submit">{label}</button>,
}));
vi.mock('@/form/TosNotification', () => ({ TosNotification: () => null }));
// The steps as plain buttons, each picking itself the way the rail does.
vi.mock('@/wizard/FormSteps', () => ({
  FormSteps: ({ steps, onSelect }) =>
    steps.map((step) => (
      <button key={step.id} type="button" onClick={() => onSelect?.(step.id)}>
        {step.label}
      </button>
    )),
}));
vi.mock('@/proposals/ProposalCostTotal', () => ({
  ProposalCostTotal: () => null,
}));

const renderSidebar = (canSubmitProposal?: boolean, props = {}) =>
  renderWithProviders(
    <ProposalSidebar
      steps={[]}
      completedSteps={[]}
      saveAsDraft={vi.fn()}
      editable
      canSubmitProposal={canSubmitProposal}
      {...props}
    />,
  );

describe('ProposalSidebar', () => {
  it('offers Submit to whoever may submit the proposal', () => {
    renderSidebar(true);
    expect(screen.getByRole('button', { name: 'Submit' })).toBeInTheDocument();
  });

  it('leaves submitting to a manager for a proposal administrator', () => {
    renderSidebar(false);
    expect(
      screen.queryByRole('button', { name: 'Submit' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('Only a proposal manager can submit the proposal.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Save as draft' }),
    ).toBeInTheDocument();
  });

  it('hands the step picked in Progress to the form', async () => {
    const onSelectStep = vi.fn();
    renderWithProviders(
      <ProposalSidebar
        steps={[
          { id: 'step-project', label: 'Project details', component: null },
          {
            id: 'step-compliance',
            label: 'Compliance checklist',
            component: null,
          },
        ]}
        completedSteps={[false, false]}
        saveAsDraft={vi.fn()}
        editable
        onSelectStep={onSelectStep}
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Compliance checklist' }),
    );
    expect(onSelectStep).toHaveBeenCalledWith('step-compliance');
  });

  it('holds Save as draft back while a field holds a value it refuses', () => {
    renderSidebar(true, { hasUnsavedChanges: true, hasRefusedValues: true });
    expect(
      screen.getByRole('button', { name: 'Save as draft' }),
    ).toBeDisabled();
  });

  it('offers Save as draft for unsaved changes otherwise', () => {
    renderSidebar(true, { hasUnsavedChanges: true });
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled();
  });
});
