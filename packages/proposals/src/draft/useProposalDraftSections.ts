import { useCallback, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { ScrollContainer } from 'waldur-ui';
import { StepDefinition } from 'waldur-wizard';

import {
  COMPLIANCE_STEP,
  ComplianceCard,
  getComplianceCards,
  getQuestionStep,
} from '../applicationForm/complianceCards';
import {
  getMinimumDocuments,
  isProposalFieldFilled,
} from '../configuration/projectDetailsFields';
import {
  areRequestAnswersComplete,
  useRequestAnswersCompletion,
} from '../requests/requestAnswers';
import { isRequestComplete } from '../requests/requestedResourceOptions';

import {
  anyFieldUnlocked,
  isFieldEditable,
  isPartEditable,
} from './changeRequests';
import { hasRequiredComplianceQuestion } from './formAnswers';
import { ProposalStepsCall } from './proposalSteps';
import { isComplianceComplete } from './saveDraft';
import { useAccordionUrlState } from './useAccordionUrlState';
import { useGoToComplianceQuestion } from './useGoToComplianceQuestion';
import { useOpenFromRail } from './useOpenFromRail';
import { useProposalDraft } from './useProposalDraft';

interface ProposalDraftSectionsOptions {
  proposal: Proposal;
  call?: Pick<
    ProposalStepsCall,
    'proposal_field_config' | 'allowed_duration_months'
  >;
  draft: ReturnType<typeof useProposalDraft>;
  /** Every request of the proposal, not the page a table shows. */
  resourceRows: any[] | undefined;
  /** The page's sections, drawn by its own components (createProposalSteps). */
  createSteps(
    call: ProposalStepsCall,
    options: { complianceRequired: boolean },
  ): StepDefinition[];
  /** What draws a card of an application form that has sections. */
  cardComponent: StepDefinition['component'];
  /** What scrolls, where it is not the window; keep it stable. */
  scrollContainer?: ScrollContainer;
}

/** A card of a call's form that has sections, in place of the single
 * compliance step. */
const toCardStep = (
  card: ComplianceCard,
  component: StepDefinition['component'],
): StepDefinition => ({
  label: card.title,
  id: card.id,
  component,
  required: card.required,
  params: { card },
});

/**
 * The sections of a proposal being filled in: which are shown, which are
 * complete, and which are open. The open ones are kept in the URL.
 */
export const useProposalDraftSections = ({
  proposal,
  call,
  draft,
  resourceRows,
  createSteps,
  cardComponent,
  scrollContainer,
}: ProposalDraftSectionsOptions) => {
  const { checklistData, complianceParts, changeRequests, changesRequested } =
    draft;

  // Only add compliance step if checklist has questions
  const shouldAddComplianceStep = checklistData?.questions?.length > 0;

  const complianceRequired = hasRequiredComplianceQuestion(
    checklistData?.questions,
  );

  // Calculate steps based on whether proposal has meaningful compliance checklist
  const formSteps = useMemo(() => {
    // The compliance step is driven by the checklist query rather than the
    // call's own flag, so a synthetic value stands in for it; what Project
    // details asks for comes from the real call.
    return createSteps(
      {
        compliance_checklist: shouldAddComplianceStep ? 'exists' : undefined,
        proposal_field_config: call?.proposal_field_config,
        allowed_duration_months: call?.allowed_duration_months,
      },
      { complianceRequired },
    );
  }, [createSteps, shouldAddComplianceStep, complianceRequired, call]);
  // Changes asked of a submitted proposal reopen only the sections holding
  // a part they unlock; a draft shows them all.
  const shownSteps = useMemo(() => {
    if (!changesRequested) return formSteps;
    const unlocked = (part: string) => isPartEditable(proposal, part);
    const shown: Record<string, boolean> = {
      'step-general': true,
      'step-project': anyFieldUnlocked(changeRequests) || unlocked('documents'),
      [COMPLIANCE_STEP]: unlocked('compliance'),
      'step-resource-requests': unlocked('resources'),
      'step-team': unlocked('team'),
    };
    return formSteps.filter((step) => shown[step.id] ?? false);
  }, [formSteps, changesRequested, changeRequests, proposal]);

  // Get panel IDs for accordion URL state management
  const panelIds = useMemo(
    () =>
      shownSteps.flatMap((step) =>
        step.id === COMPLIANCE_STEP && complianceParts
          ? complianceParts.map((part) => part.id)
          : step.id,
      ),
    [shownSteps, complianceParts],
  );

  // Manage accordion open/closed state via URL query params.
  // Project details is open on arrival: it holds the first fields the
  // applicant has to fill in, so an all-collapsed page gives no hint of where
  // to start. An explicit `panels` param in the URL still wins.
  const { isPanelOpen, togglePanel } = useAccordionUrlState(panelIds, [
    'step-project',
  ]);
  // Picking a section in Progress opens it, as well as scrolling to it.
  // Details overview does not fold: there is nothing to open.
  const isSectionOpen = useCallback(
    (id: string) => id === 'step-general' || isPanelOpen(id),
    [isPanelOpen],
  );
  const openPanel = useCallback(
    (id: string) => togglePanel(id, true),
    [togglePanel],
  );
  const openFromRail = useOpenFromRail(
    isSectionOpen,
    openPanel,
    scrollContainer,
  );
  const stepOfQuestion = useCallback(
    (uuid: string) => getQuestionStep(complianceParts, uuid),
    [complianceParts],
  );
  const goToQuestion = useGoToComplianceQuestion(
    isSectionOpen,
    openPanel,
    stepOfQuestion,
  );
  const showsCompliance = shownSteps.some(
    (step) => step.id === COMPLIANCE_STEP,
  );

  // Whether each request has answered the questions its offering asks.
  const requestAnswersCompleted = useRequestAnswersCompletion(
    proposal.uuid,
    resourceRows,
  );

  /** The sections to show for the form's current values, with a card per
   * section of an application form that has them. `refusedAnswers`: see
   * answerErrors. */
  const getPageSteps = (
    values: Record<string, any>,
    refusedAnswers?: Record<string, unknown>,
  ): StepDefinition[] =>
    // A card its conditions hide, or with nothing to show, drops out
    // with its Progress entry.
    complianceParts
      ? shownSteps.flatMap((step) =>
          step.id === COMPLIANCE_STEP
            ? getComplianceCards(
                complianceParts,
                checklistData.questions,
                values,
                checklistData.checklist?.name || translate('Application form'),
                refusedAnswers,
              ).map((card) => toCardStep(card, cardComponent))
            : step,
        )
      : shownSteps;

  /** Whether a section has all it needs for the proposal to be submitted. */
  const isStepCompleted = (
    step: StepDefinition,
    values: Record<string, any>,
    refusedAnswers?: Record<string, unknown>,
  ): boolean => {
    if (step.params?.card) {
      return step.params.card.completed;
    }
    // Special handling for compliance step - real-time client-side validation
    if (step.id === COMPLIANCE_STEP) {
      return isComplianceComplete(checklistData, values, refusedAnswers);
    }
    // A row on its own is not a request. Attaching an offering creates
    // one asking for nothing, which would otherwise tick this step green
    // and let the applicant submit a proposal awarded zero of everything
    // — validate_requested_amounts_present refuses exactly that. A
    // required option of the offering left unanswered (a QoS, say) is
    // refused the same way.
    // Judged on every request: resources_init holds only the rows the
    // table last fetched (one page, the filtered offering, the first page
    // in templates mode). The full list is the query every add, edit
    // and delete already invalidates; the table's rows stand in until it
    // loads.
    if (step.id === 'step-resource-requests') {
      const rows = resourceRows ?? values?.resources_init ?? [];
      return (
        rows.length > 0 &&
        rows.every(isRequestComplete) &&
        areRequestAnswersComplete(rows, requestAnswersCompleted)
      );
    }
    if (step.required && step.requiredFields?.length) {
      // Of a submitted proposal, only what the changes asked for unlock,
      // as the backend judges it: a gap in a field still locked is not
      // the applicant's to fill.
      return step.requiredFields.every(
        (fieldName) =>
          !isFieldEditable(proposal, fieldName) ||
          isProposalFieldFilled(
            fieldName,
            values,
            proposal,
            getMinimumDocuments(call?.proposal_field_config),
          ),
      );
    }
    return true;
  };

  return {
    getPageSteps,
    isStepCompleted,
    showsCompliance,
    isPanelOpen,
    togglePanel,
    openPanel,
    openFromRail,
    goToQuestion,
  };
};
