import { renderWithProviders } from '@/test/harness';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, onTestFinished } from 'vitest';

import { setRoleNameSource } from '../roleNames';

import { ProposalSidebar } from './ProposalSidebar';

// The button with its reasons as its title, and the note its floating copy
// carries below xl.
vi.mock('waldur-form', async (original) => ({
  ...(await original<typeof import('waldur-form')>()),
  FloatingSubmitButton: ({ label, errors, floatingNote }) => (
    <>
      <button type="submit" title={errors?.join(' ')}>
        {label}
      </button>
      <div data-testid="floating-note">{floatingNote}</div>
    </>
  ),
}));
// The steps as plain buttons, each picking itself the way the rail does.
vi.mock('waldur-ui', async (original) => ({
  ...(await original<typeof import('waldur-ui')>()),
  StepNav: ({ steps, onSelect, className }) => (
    <div data-testid="steps" className={className}>
      {steps.map((step) => (
        <button key={step.id} type="button" onClick={() => onSelect?.(step.id)}>
          {step.label}
        </button>
      ))}
    </div>
  ),
}));
vi.mock('../requests/ProposalCostTotal', () => ({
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

  it('keeps the reason the last submit was refused in view', () => {
    const reason = '“plan.pdf” has 12 pages, limit 10.';
    renderSidebar(true, { refusedSubmit: [reason] });
    expect(screen.getByText('Not submitted')).toBeInTheDocument();
    expect(screen.getByText(reason)).toBeInTheDocument();
  });

  it('leaves submitting to a manager for a proposal administrator', () => {
    renderSidebar(false);
    expect(
      screen.queryByRole('button', { name: 'Submit' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('Only the proposal manager can submit the proposal.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Save as draft' }),
    ).toBeInTheDocument();
  });

  it('names a renamed manager role as staff do', () => {
    setRoleNameSource((role) =>
      role === 'PROPOSAL.MANAGER' ? 'Lead applicant' : undefined,
    );
    onTestFinished(() => setRoleNameSource(() => undefined));
    renderSidebar(false);
    expect(
      screen.getByText('Only the Lead applicant can submit the proposal.'),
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

  it('keeps Progress in place when a section appears', () => {
    const step = (id: string) => ({ id, label: id, component: null });
    const sidebar = (ids: string[]) => (
      <ProposalSidebar
        steps={ids.map(step)}
        completedSteps={[]}
        saveAsDraft={vi.fn()}
        editable
      />
    );
    const { rerender } = renderWithProviders(sidebar(['step-a', 'step-c']));
    const entry = screen.getByRole('button', { name: 'step-a' });

    rerender(sidebar(['step-a', 'step-b', 'step-c']));

    expect(screen.getByRole('button', { name: 'step-b' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'step-a' })).toBe(entry);
  });

  it('lets Progress scroll only with more steps than a form without sections has', () => {
    const steps = (count: number) => ({
      steps: Array.from({ length: count }, (_, index) => ({
        id: `step-${index}`,
        label: `Step ${index}`,
        component: null,
      })),
    });
    const { unmount } = renderSidebar(true, steps(5));
    expect(screen.getByTestId('steps')).not.toHaveClass(
      'page-xl:overflow-y-auto',
    );
    unmount();
    renderSidebar(true, steps(6));
    expect(screen.getByTestId('steps')).toHaveClass('page-xl:overflow-y-auto');
  });

  it('holds Save as draft back while a field holds a value it refuses', () => {
    renderSidebar(true, { hasUnsavedChanges: true, hasRefusedValues: true });
    expect(
      screen.getByRole('button', { name: 'Save as draft' }),
    ).toBeDisabled();
  });

  it('holds Save as draft and Submit back while a file is uploading', () => {
    renderSidebar(true, { hasUnsavedChanges: true, uploading: true });
    expect(
      screen.getByRole('button', { name: 'Save as draft' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveAttribute(
      'title',
      'Wait until the files finish uploading.',
    );
  });

  it('offers Save as draft for unsaved changes otherwise', () => {
    renderSidebar(true, { hasUnsavedChanges: true });
    expect(screen.getByRole('button', { name: 'Save as draft' })).toBeEnabled();
  });

  it('lists the missing answers under Submit and hands the one picked to the form', async () => {
    const onSelectMissingAnswer = vi.fn();
    renderSidebar(true, {
      missingAnswers: [
        { uuid: 'q1', description: 'Is your research ethical?' },
        { uuid: 'q2', description: 'Name the data steward' },
      ],
      onSelectMissingAnswer,
    });

    const list = screen.getByRole('navigation', {
      name: 'Before you can submit',
    });
    expect(within(list).getAllByRole('button')).toHaveLength(2);
    await userEvent.click(
      within(list).getByRole('button', { name: 'Name the data steward' }),
    );
    expect(onSelectMissingAnswer).toHaveBeenCalledWith('q2');
  });

  it('shows no list when nothing is missing', () => {
    renderSidebar(true, { missingAnswers: [] });
    expect(screen.queryByText('Before you can submit')).not.toBeInTheDocument();
    expect(screen.getByTestId('floating-note')).toBeEmptyDOMElement();
  });

  it('lists the first five missing answers and the rest behind a toggle', async () => {
    const missingAnswers = Array.from({ length: 7 }, (_, index) => ({
      uuid: `q${index}`,
      description: `Question text ${index}`,
    }));
    renderSidebar(true, { missingAnswers });

    const list = screen.getByRole('navigation', {
      name: 'Before you can submit',
    });
    const items = () => within(list).getAllByRole('listitem');
    expect(items()).toHaveLength(5);
    expect(
      within(items()[0]).getByRole('button', { name: 'Question text 0' }),
    ).toHaveAttribute('title', 'Question text 0');

    await userEvent.click(
      within(list).getByRole('button', { name: 'Show all (7)' }),
    );
    expect(items()).toHaveLength(7);

    await userEvent.click(
      within(list).getByRole('button', { name: 'Show fewer' }),
    );
    expect(items()).toHaveLength(5);
  });

  it('names a missing answer with no question text by its place', () => {
    renderSidebar(true, {
      missingAnswers: [{ uuid: 'q3', description: '', position: 3 }],
    });
    const list = screen.getByRole('navigation', {
      name: 'Before you can submit',
    });
    expect(
      within(list).getByRole('button', { name: 'Question 3' }),
    ).toBeInTheDocument();
  });

  it('marks an answer its field refuses as invalid', () => {
    renderSidebar(true, {
      missingAnswers: [
        { uuid: 'q1', description: 'Phone number', invalid: true },
        { uuid: 'q2', description: 'Data steward' },
      ],
    });
    const list = screen.getByRole('navigation', {
      name: 'Before you can submit',
    });
    expect(
      within(list)
        .getAllByRole('button')
        .map((item) => item.textContent),
    ).toEqual(['Phone numberInvalid answer', 'Data steward']);
  });

  const steps = [
    { id: 'step-project', label: 'Project details', component: null },
    { id: 'step-compliance', label: 'Compliance checklist', component: null },
    { id: 'step-team', label: 'Project team', component: null },
    {
      id: 'step-resource-requests',
      label: 'Resource requests',
      component: null,
    },
  ].map((step) => ({ ...step, required: true }));

  it('lists the incomplete required sections first, in form order, and opens the one picked', async () => {
    const onSelectStep = vi.fn();
    renderSidebar(true, {
      steps,
      completedSteps: [false, true, true, false],
      missingAnswers: [{ uuid: 'q1', description: 'Data steward' }],
      onSelectStep,
    });
    const list = screen.getByRole('navigation', {
      name: 'Before you can submit',
    });
    expect(
      within(list)
        .getAllByRole('button')
        .map((item) => item.textContent),
    ).toEqual([
      'Project detailsIncomplete',
      'Resource requestsIncomplete',
      'Data steward',
    ]);

    await userEvent.click(
      within(list).getByRole('button', { name: /Resource requests/ }),
    );
    expect(onSelectStep).toHaveBeenCalledWith('step-resource-requests');
  });

  it('leaves the compliance section to its own questions when they are listed', () => {
    renderSidebar(true, {
      steps,
      completedSteps: [true, false, true, true],
      missingAnswers: [{ uuid: 'q1', description: 'Data steward' }],
    });
    const list = screen.getByRole('navigation', {
      name: 'Before you can submit',
    });
    expect(
      within(list)
        .getAllByRole('button')
        .map((item) => item.textContent),
    ).toEqual(['Data steward']);
  });

  it('counts sections and questions together under one toggle', () => {
    renderSidebar(true, {
      steps,
      completedSteps: [false, true, true, false],
      missingAnswers: Array.from({ length: 5 }, (_, index) => ({
        uuid: `q${index}`,
        description: `Question text ${index}`,
      })),
    });
    const list = screen.getByRole('navigation', {
      name: 'Before you can submit',
    });
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    expect(
      within(list).getByRole('button', { name: 'Show all (7)' }),
    ).toBeInTheDocument();
  });

  it('counts what is still needed by the floating Submit and goes to the list', async () => {
    renderSidebar(true, {
      missingAnswers: [
        { uuid: 'q1', description: 'Phone number' },
        { uuid: 'q2', description: 'Data steward' },
      ],
    });
    await userEvent.click(
      within(screen.getByTestId('floating-note')).getByRole('button', {
        name: 'Still needed: 2',
      }),
    );
    expect(screen.getByText('Before you can submit')).toHaveFocus();
  });

  const refusal = {
    can_submit: false,
    error: 'Answer the required questions of the compliance checklist.',
    code: null,
    unanswered_questions: null,
  };
  const submitReasons = () =>
    screen.getByRole('button', { name: 'Submit' }).getAttribute('title');

  it("asks to save first while the backend's refusal predates unsaved changes", () => {
    const { rerender } = renderSidebar(true, {
      canSubmit: refusal,
      hasUnsavedChanges: true,
    });
    expect(submitReasons()).toBe('Save your draft to check it again.');

    // Saved: the backend's verdict on what was saved.
    rerender(
      <ProposalSidebar
        steps={[]}
        completedSteps={[]}
        saveAsDraft={vi.fn()}
        editable
        canSubmitProposal
        canSubmit={refusal}
      />,
    );
    expect(submitReasons()).toBe(refusal.error);
  });

  it("adds the backend's reason to an incomplete section", () => {
    const error = 'At least 3 supporting documents are required, 1 attached.';
    renderSidebar(true, {
      steps,
      completedSteps: [false, true, true, true],
      canSubmit: { ...refusal, error },
    });
    expect(submitReasons()).toContain(error);
  });

  it("shows the page's own footer only where the actions are", () => {
    const { rerender } = renderSidebar(true, { footer: 'Terms of service' });
    expect(screen.getByText('Terms of service')).toBeInTheDocument();

    rerender(
      <ProposalSidebar
        steps={[]}
        saveAsDraft={vi.fn()}
        footer="Terms of service"
      />,
    );
    expect(screen.queryByText('Terms of service')).not.toBeInTheDocument();
  });
});
