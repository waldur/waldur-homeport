import { WarningCircleIcon } from '@phosphor-icons/react';
import { ReactNode, useMemo } from 'react';
import { ProposalCanSubmitResponse } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { Panel } from '@/core/Panel';
import { FloatingSubmitButton } from '@/form/FloatingSubmitButton';
import { SidebarProps } from '@/form/SidebarProps';
import { TosNotification } from '@/form/TosNotification';
import { translate } from '@/i18n';
import { ProposalCostTotal } from '@/proposals/ProposalCostTotal';
import { FormSteps } from '@/wizard/FormSteps';

interface CompletionPageSidebarProps extends SidebarProps {
  saveAsDraft(): void;
  /** Deleting the draft, for whoever may: shown below Save as draft. */
  deleteAction?: ReactNode;
  isSaving?: boolean;
  /** Whether the form holds edits that Save as draft has not sent yet. */
  hasUnsavedChanges?: boolean;
  editable?: boolean;
  /** Every requested resource, for the summary. */
  resourceRows?: any[];
  /** The call's fixed duration, for the summary's project length. */
  fixedDurationDays?: number | null;
  /** The length chosen from the call's list, for the summary. */
  chosenDurationMonths?: number | null;
  /**
   * What the backend says about submitting, and why not when it refuses.
   * The steps below only know whether a section was filled in; this covers
   * the rules the submit action itself enforces — a missing requested amount,
   * a missing purchase order — which otherwise surface as a rejected request
   * after the applicant has already pressed the button.
   */
  canSubmit?: ProposalCanSubmitResponse;
  /** A field fails its check: a summary or description over its limit, a
   * checklist answer outside its range, a repeating group short of rows.
   * handleSubmit would only mark the fields and stop; the button says so
   * instead. */
  hasValidationErrors?: boolean;
  /** A field holds a value its check refuses, which the backend would refuse
   * too (an answer outside its range, a text over its limit; not an answer
   * left out). Save as draft waits until it is corrected, so it never stores
   * half of the form. */
  hasRefusedValues?: boolean;
  /** Whether the viewer may submit the proposal. A proposal administrator
   * edits it but leaves submitting to a proposal manager. */
  canSubmitProposal?: boolean;
  /** The proposal was sent back for changes: its submit sends them. */
  changesRequested?: boolean;
  /** Called with the step's id when it is picked in Progress. */
  onSelectStep?(id: string): void;
}

export const ProposalSidebar = (props: CompletionPageSidebarProps) => {
  // Check which required steps are incomplete based on completedSteps
  const incompleteRequiredSteps = useMemo(() => {
    return props.steps.filter(
      (step, index) => step.required && !props.completedSteps?.[index],
    );
  }, [props.steps, props.completedSteps]);

  const hasIncompleteSteps = incompleteRequiredSteps.length > 0;
  const serverRefusal =
    props.canSubmit && props.canSubmit.can_submit === false
      ? props.canSubmit.error
      : null;

  const submitErrors = useMemo(() => {
    const reasons: string[] = [];
    if (hasIncompleteSteps) {
      reasons.push(
        translate('Complete all required sections to proceed: {sections}', {
          sections: incompleteRequiredSteps
            .map((step) => step.label)
            .join(', '),
        }),
      );
    }
    if (props.hasValidationErrors) {
      reasons.push(translate('Correct the fields marked as invalid.'));
    }
    if (serverRefusal) {
      reasons.push(serverRefusal);
    }
    return reasons.length ? reasons : undefined;
  }, [
    hasIncompleteSteps,
    incompleteRequiredSteps,
    props.hasValidationErrors,
    serverRefusal,
  ]);

  return (
    <>
      <Panel title={translate('Progress')} cardBordered className="mb-4">
        <FormSteps
          key={`steps-${props.steps.length}`}
          steps={props.steps}
          completedSteps={props.completedSteps}
          errors={{}}
          showRequiredErrors
          onSelect={props.onSelectStep}
        />
      </Panel>
      {/* In view wherever the applicant has scrolled to. Renders nothing when
          there is nothing to total. */}
      <ProposalCostTotal
        rows={props.resourceRows || []}
        fixedDurationDays={props.fixedDurationDays}
        chosenDurationMonths={props.chosenDurationMonths}
        panel
      />
      {props.editable && (
        <>
          {props.canSubmitProposal === false ? (
            <p className="text-quaternary mb-0" data-testid="submit-by-manager">
              {translate('Only a proposal manager can submit the proposal.')}
            </p>
          ) : (
            <FloatingSubmitButton
              submitting={props.submitting}
              label={
                props.changesRequested
                  ? translate('Submit changes')
                  : translate('Submit')
              }
              variant="primary"
              disabled={
                props.isSaving ||
                hasIncompleteSteps ||
                props.hasValidationErrors ||
                Boolean(serverRefusal)
              }
              errors={submitErrors}
            />
          )}

          <BaseButton
            onClick={props.saveAsDraft}
            label={
              props.changesRequested
                ? translate('Save changes')
                : translate('Save as draft')
            }
            variant="secondary"
            className="w-full mt-1.5"
            disabled={
              props.submitting ||
              !props.hasUnsavedChanges ||
              props.hasRefusedValues
            }
            disabledReason={
              props.submitting
                ? translate('Saving draft...')
                : !props.hasUnsavedChanges
                  ? translate('No unsaved changes')
                  : translate('Correct the fields marked as invalid.')
            }
            pending={props.isSaving}
            size="lg"
          />
          {props.hasUnsavedChanges && !props.isSaving && (
            <p className="flex items-center justify-center gap-1 text-warning text-sm mt-1.5 mb-0">
              <WarningCircleIcon size={16} weight="bold" />
              {translate('You have unsaved changes')}
            </p>
          )}
          {props.deleteAction}
          <TosNotification />
        </>
      )}
    </>
  );
};
