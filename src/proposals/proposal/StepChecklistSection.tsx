import { useCurrentStateAndParams } from '@uirouter/react';
import { ComponentProps, FC, PropsWithChildren, ReactNode } from 'react';

import { AnswerComponentsContext } from 'waldur-projects';
import {
  ChecklistQuestions as SharedChecklistQuestions,
  ChecklistStep,
  StepChecklistActions,
  StepChecklistForm,
} from 'waldur-proposals';
import { AccordionCard } from 'waldur-ui';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { NavigationBlocker } from '@/form/NavigationBlocker';
import { translate } from '@/i18n';
import { PortalRichTextAnswer } from '@/marketplace-checklist/QuestionAnswerField';
import { Proposal } from '@/proposals/types';

import { useConfirmApplicantChange } from './actingForApplicant';
import { ComplianceStatusBadge } from './ComplianceStatusBadge';
import { sectionOpenProps, useSectionOpenState } from './sectionOpen';

// The step's form and its save are waldur-proposals', shared with the
// Expert workspace; the portal's imports of them stay as they were.
export {
  answerSubmitErrors,
  checklistInitialValues,
  showsStepChecklist,
  stepChecklistKey,
  stepChecklistQuery,
} from 'waldur-proposals';
export type { StepChecklistActions } from 'waldur-proposals';

/** Rich text with images where the portal's features show them. */
const PORTAL_COMPONENTS = { rich_text: PortalRichTextAnswer };

/** Gives the shared question fields the portal's rich text answer. */
export const PortalAnswerComponents: FC<PropsWithChildren> = ({ children }) => (
  <AnswerComponentsContext.Provider value={PORTAL_COMPONENTS}>
    {children}
  </AnswerComponentsContext.Provider>
);

/**
 * The visible questions of a checklist as form fields, as waldur-proposals
 * draws them, with the portal's rich text answer.
 */
export const ChecklistQuestions: FC<
  ComponentProps<typeof SharedChecklistQuestions>
> = (props) => (
  <PortalAnswerComponents>
    <SharedChecklistQuestions {...props} />
  </PortalAnswerComponents>
);

const ChecklistFrame: FC<{
  embedded?: boolean;
  title: string;
  badge: ReactNode;
  children: ReactNode;
}> = ({ embedded, title, badge, children }) => {
  const openState = useSectionOpenState();
  return embedded ? (
    <div className="mt-3">
      <div className="flex justify-between items-center mb-3">
        <h5 className="mb-0">{title}</h5>
        {badge}
      </div>
      {children}
    </div>
  ) : (
    <AccordionCard
      id="step-checklist"
      {...sectionOpenProps(openState, 'step-checklist', false)}
      title={title}
      subtitle={translate(
        'Questions for the current workflow step. Additional questions may appear based on answers.',
      )}
      actions={badge}
    >
      {children}
    </AccordionCard>
  );
};

/** Asks before leaving the page the form is on with answers not saved. */
const UnsavedAnswersBlocker: FC = () => {
  const { state } = useCurrentStateAndParams();
  return state?.name ? (
    <NavigationBlocker exiting={state.name} warnOnUnload />
  ) : null;
};

interface StepChecklistSectionProps {
  /** What is remarked about single questions, by question. */
  notes?: Record<string, string>;
  proposal: Proposal;
  /** The workflow_states row for the step whose checklist is shown. */
  step: ChecklistStep;
  /** Whether the current user may answer (backend is the final authority). */
  canEdit: boolean;
  refetch?: () => void;
  /**
   * The contribution whose answers are shown and saved; the caller's own
   * contribution to the step when left out.
   */
  contributionUuid?: string;
  /** Rendered inside a contribution's card rather than as a card of its own. */
  embedded?: boolean;
  /**
   * The caller's actions next to Save answers, such as submitting the step:
   * they save the form's answers first. Rendered even when there is no form
   * to save.
   */
  renderActions?(actions: StepChecklistActions): ReactNode;
  /** Ask before leaving the page with answers not saved. */
  guardUnsaved?: boolean;
}

// Renders the checklist attached to a workflow step on the proposal detail:
// waldur-proposals' step form in the page's card, with the portal's rich
// text, its leave-page guard and the confirmation of answering for the
// applicant.
export const StepChecklistSection: FC<StepChecklistSectionProps> = ({
  proposal,
  step,
  canEdit,
  refetch,
  contributionUuid,
  embedded,
  renderActions,
  guardUnsaved,
  notes,
}) => {
  // The answers of an applicant's step, given by someone else.
  const confirmChange = useConfirmApplicantChange(proposal);
  const applicantStep =
    step.kind === 'applicant_action' || step.completer === 'applicant';
  return (
    <AnswerComponentsContext.Provider value={PORTAL_COMPONENTS}>
      <StepChecklistForm
        proposalUuid={proposal.uuid}
        step={step}
        canEdit={canEdit}
        refetch={refetch}
        contributionUuid={contributionUuid}
        notes={notes}
        saveLabel={
          embedded ? translate('Save answers') : translate('Submit answers')
        }
        // Inside a contribution's card the form sits on the page, not in a
        // dialog.
        closeModal={!embedded}
        confirmSave={
          applicantStep
            ? () =>
                confirmChange(
                  translate("Answer the applicant's checklist for {step}.", {
                    step: step.step_name,
                  }),
                )
            : undefined
        }
        loading={
          embedded ? (
            <LoadingSpinner />
          ) : (
            <AccordionCard id="step-checklist" title={translate('Checklist')}>
              <LoadingSpinner />
            </AccordionCard>
          )
        }
        renderFrame={({ children, badgeStatus }) => (
          <ChecklistFrame
            embedded={embedded}
            title={
              step.checklist_status?.checklist_name || translate('Checklist')
            }
            badge={<ComplianceStatusBadge status={badgeStatus} />}
          >
            {children}
          </ChecklistFrame>
        )}
        renderActions={renderActions}
        unsavedGuard={guardUnsaved ? <UnsavedAnswersBlocker /> : null}
      />
    </AnswerComponentsContext.Provider>
  );
};
