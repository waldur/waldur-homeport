import { DrawerProvider } from '@/drawer/DrawerContext';
import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import { FC, PropsWithChildren } from 'react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProtectedCallsWorkflowStepKindsList } from 'waldur-js-client';

import { STEP_KINDS } from '../workflow/stepKinds.fixture';

import { WorkflowStepExpandableRow } from './WorkflowStepExpandableRow';
import { WorkflowStepsContext } from './WorkflowStepsContext';

// The shared table registers itself in the app's store.
const StoreWrapper: FC<PropsWithChildren> = ({ children }) => (
  <DrawerProvider>
    <Provider store={configureStore()({ tables: {} })}>{children}</Provider>
  </DrawerProvider>
);

const step = (overrides: Record<string, unknown>) =>
  ({
    uuid: 'step-1',
    key: 'panel_review',
    kind: 'decision',
    outcome_set: 'approval',
    completer: 'panel_member',
    transition_mode: 'automatic_on_completion',
    criteria: [],
    responsible_users: [],
    ...overrides,
  }) as any;

beforeEach(() => {
  vi.mocked(proposalProtectedCallsWorkflowStepKindsList).mockResolvedValue({
    data: STEP_KINDS,
  } as any);
});

describe('WorkflowStepExpandableRow evaluators', () => {
  it("shows what the page renders for the step's evaluators", () => {
    renderWithProviders(
      <WorkflowStepsContext.Provider
        value={{
          steps: [],
          renderEvaluators: (row) => <p>Evaluators of {row.key}</p>,
        }}
      >
        <WorkflowStepExpandableRow row={step({})} />
      </WorkflowStepsContext.Provider>,
      { wrapper: StoreWrapper },
    );
    expect(screen.getByText('Evaluators of panel_review')).toBeInTheDocument();
  });

  it('leaves them out where the page has none', () => {
    renderWithProviders(<WorkflowStepExpandableRow row={step({})} />, {
      wrapper: StoreWrapper,
    });
    expect(screen.queryByTestId('step-evaluators')).toBeNull();
  });
});

describe('WorkflowStepExpandableRow form', () => {
  const withForm = step({ checklist: 'form-1', checklist_name: 'Panel form' });

  it("links the step's form where the page says it is edited", () => {
    renderWithProviders(
      <WorkflowStepsContext.Provider
        value={{ steps: [], stepFormHref: (row) => `/steps/${row.uuid}/` }}
      >
        <WorkflowStepExpandableRow row={withForm} />
      </WorkflowStepsContext.Provider>,
      { wrapper: StoreWrapper },
    );
    expect(screen.getByRole('link', { name: 'Panel form' })).toHaveAttribute(
      'href',
      '/steps/step-1/',
    );
  });

  it('names it without a link otherwise', () => {
    renderWithProviders(<WorkflowStepExpandableRow row={withForm} />, {
      wrapper: StoreWrapper,
    });
    expect(screen.getByText('Panel form')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Panel form' })).toBeNull();
  });
});

describe('WorkflowStepExpandableRow allocation timing', () => {
  it('shows allocation timing on the allocation decision', () => {
    renderWithProviders(
      <WorkflowStepExpandableRow
        row={step({
          is_allocation_decision: true,
          allocation_time: 'fixed_date',
        })}
      />,
      { wrapper: StoreWrapper },
    );
    expect(screen.getByText(/Allocation timing/)).toBeInTheDocument();
    expect(screen.getByText('Fixed date')).toBeInTheDocument();
  });

  it('leaves it out on any other decision', () => {
    renderWithProviders(<WorkflowStepExpandableRow row={step({})} />, {
      wrapper: StoreWrapper,
    });
    expect(screen.queryByText(/Allocation timing/)).not.toBeInTheDocument();
  });
});

describe('WorkflowStepExpandableRow outcome shown with the results', () => {
  const OUTCOME = /Outcome shown when the results are published/;
  const REPORT = /Released report shown when the results are published/;
  const renderStep = (overrides: Record<string, unknown>) =>
    renderWithProviders(
      <WorkflowStepExpandableRow
        row={step({
          applicant_visibility_timing: 'at_results_publication',
          blind_review: true,
          ...overrides,
        })}
      />,
      { wrapper: StoreWrapper },
    );

  it('says so of a step the applicant sees', async () => {
    renderStep({ applicant_visible: true, release_to_applicant: true });
    expect(await screen.findByText(OUTCOME)).toBeInTheDocument();
  });

  it('speaks of the report alone where only that reaches the applicant', async () => {
    renderStep({ applicant_visible: false, release_to_applicant: true });
    expect(await screen.findByText(REPORT)).toBeInTheDocument();
    expect(screen.queryByText(OUTCOME)).toBeNull();
  });

  it('says nothing of a step the applicant never hears of', async () => {
    renderStep({ applicant_visible: false, release_to_applicant: false });
    expect(await screen.findByText(/Blind review/)).toBeInTheDocument();
    expect(screen.queryByText(OUTCOME)).toBeNull();
    expect(screen.queryByText(REPORT)).toBeNull();
  });
});
