import { ComponentType, createContext, ReactNode } from 'react';
import { CallWorkflowStep, ProtectedCall as Call } from 'waldur-js-client';

/** What a step's row menu needs to offer the step's mail. */
export interface StepNotificationsActionProps {
  row: CallWorkflowStep;
  call: Call;
}

/**
 * What the steps table knows that a step's expanded row needs: the call,
 * its other steps (to name the step assigning an evaluator role), whether
 * the call may be changed, and what the page around the table adds.
 */
export interface WorkflowStepsContextValue {
  call?: Call;
  steps: CallWorkflowStep[];
  isReadOnly?: boolean;
  viewOnly?: boolean;
  /** Who evaluates the step, under its details: the portal manages the
   * call's team there; the Call designer leaves it out. */
  renderEvaluators?: (
    step: CallWorkflowStep,
    refetch: (() => void) | undefined,
    context: WorkflowStepsContextValue,
  ) => ReactNode;
  /** Where the step's form is edited, when the page links to it. */
  stepFormHref?: (step: CallWorkflowStep) => string | undefined;
}

export const WorkflowStepsContext = createContext<WorkflowStepsContextValue>({
  steps: [],
});

/** The row menu's entry for the step's mail. */
export type StepNotificationsAction =
  ComponentType<StepNotificationsActionProps>;
