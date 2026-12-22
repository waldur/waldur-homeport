import { screen, waitFor } from '@testing-library/react';
import { FC, PropsWithChildren } from 'react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProtectedCallsWorkflowStepKindsList } from 'waldur-js-client';

import {
  WorkflowStepExpandableRow,
  WorkflowStepsContext,
} from 'waldur-proposals';
import { STEP_KINDS } from 'waldur-proposals/src/workflow/stepKinds.fixture';

import { DrawerProvider } from '@/drawer/DrawerContext';
import { renderWithProviders } from '@/test/harness';

import { renderStepEvaluators } from './WorkflowStepsSection';

// The shared table registers itself in the app's store.
const StoreWrapper: FC<PropsWithChildren> = ({ children }) => (
  <DrawerProvider>
    <Provider store={configureStore()({ tables: {} })}>
      <WorkflowStepsContext.Provider
        value={{ steps: [], renderEvaluators: renderStepEvaluators }}
      >
        {children}
      </WorkflowStepsContext.Provider>
    </Provider>
  </DrawerProvider>
);

beforeEach(() => {
  vi.mocked(proposalProtectedCallsWorkflowStepKindsList).mockResolvedValue({
    data: STEP_KINDS,
  } as any);
});

describe('WorkflowStepsSection evaluators', () => {
  it('lists the people of a step in its expanded row, with their role', async () => {
    renderWithProviders(
      <WorkflowStepExpandableRow
        row={
          {
            uuid: 'step-1',
            key: 'panel_review',
            kind: 'decision',
            outcome_set: 'approval',
            completer: 'panel_member',
            transition_mode: 'automatic_on_completion',
            criteria: [],
            responsible_users: [
              {
                uuid: 'u1',
                username: 'ada',
                full_name: 'Ada Lovelace',
                email: 'ada@example.org',
                is_panel_chair: true,
                is_panel_vice_chair: false,
                offerings: [],
              },
            ],
          } as any
        }
      />,
      { wrapper: StoreWrapper },
    );
    expect(screen.getByTestId('step-evaluators')).toBeInTheDocument();
    // The rows load after the first render and settle once the step
    // kinds have loaded too.
    await waitFor(() => {
      expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
      expect(screen.getByText('ada@example.org')).toBeInTheDocument();
      expect(screen.getByText('Chair')).toBeInTheDocument();
    });
  });
});
