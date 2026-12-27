import { FC, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { CallStepKindEnum, CallTemplateStep } from 'waldur-js-client';

import { kindLabel } from '../workflow/constants';
import { useWorkflowStepKinds } from '../workflow/queries';
import { useTemplateWorkflowDescription } from '../workflow-description/queries';
import {
  formatStepSummary,
  fromDescription,
} from '../workflow-description/summary';
import { WorkflowSequencePreview } from '../workflow-steps/WorkflowSequencePreview';

/**
 * The workflow a call created from a template starts with, each step with
 * the sentence the call's step list will show for it.
 */
export const CallTemplateStepsPreview: FC<{
  steps: CallTemplateStep[];
  templateUuid?: string;
  /** Only the sequence, for a parent that gives it its own heading. */
  bare?: boolean;
}> = ({ steps, templateUuid, bare }) => {
  const { data: kinds } = useWorkflowStepKinds();
  const { data: description } = useTemplateWorkflowDescription(templateUuid);
  const sequence = useMemo(
    () =>
      steps.map((step, index) => ({
        uuid: String(index),
        name: step.name,
        order: step.order ?? index,
        is_enabled: step.is_enabled,
        kind: (step.kind ?? undefined) as CallStepKindEnum | undefined,
      })),
    [steps],
  );
  return (
    <WorkflowSequencePreview
      steps={sequence}
      bare={bare}
      title={translate('Workflow')}
      description={translate(
        'The enabled steps of the template, in the order proposals go through them.',
      )}
      renderDetails={(step) =>
        step.kind ? (
          <div className="text-quaternary text-xs mt-1">
            {kindLabel(kinds, step.kind)}
          </div>
        ) : null
      }
      describe={(step) => {
        const described = description?.steps.find(
          (candidate) => candidate.order === step.order,
        );
        return described && description
          ? {
              description: formatStepSummary(
                fromDescription(described, description),
              ),
            }
          : null;
      }}
    />
  );
};
