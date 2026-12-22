import { ComponentProps, FC } from 'react';

import {
  WorkflowStepsContextValue,
  WorkflowStepsSection as SharedWorkflowStepsSection,
} from 'waldur-proposals';

import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { CALL_VALIDATION_STATE } from '@/proposals/workflow-check/WorkflowCheckPanel';

import { StepEvaluators } from './StepEvaluators';
import { WorkflowStepNotificationsAction } from './WorkflowStepNotificationsAction';

// The steps table lives in waldur-proposals, which the Call designer app
// shares. The portal adds what only it has: the call's team on each step,
// the step's mail dialog and the Validation tab.

export const renderStepEvaluators: WorkflowStepsContextValue['renderEvaluators'] =
  (step, refetch, context) => (
    <StepEvaluators step={step} refetch={refetch} {...context} />
  );

const OpenValidationLink = () => (
  <Link
    state={CALL_VALIDATION_STATE}
    params={{ tab: 'check' }}
    buttonVariant="tertiary"
    buttonSize="sm"
    label={translate('Open validation')}
  />
);

export const WorkflowStepsSection: FC<
  Pick<
    ComponentProps<typeof SharedWorkflowStepsSection>,
    'call' | 'isReadOnly' | 'viewOnly'
  >
> = (props) => (
  <SharedWorkflowStepsSection
    {...props}
    renderEvaluators={renderStepEvaluators}
    notificationsAction={WorkflowStepNotificationsAction}
    checkAction={<OpenValidationLink />}
  />
);
