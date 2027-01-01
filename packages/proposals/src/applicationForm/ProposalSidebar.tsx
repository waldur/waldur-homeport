import { WarningCircleIcon } from '@phosphor-icons/react';
import { ReactNode, useMemo, useState } from 'react';
import { FloatingSubmitButton } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { ProposalCanSubmitResponse } from 'waldur-js-client';
import { uploadingFilesReason } from 'waldur-projects';
import {
  AlertItem,
  BaseButton,
  cn,
  LinkButton,
  Panel,
  StepNav,
  StepNavProps,
} from 'waldur-ui';
import { StepDefinition, useStepStatuses } from 'waldur-wizard';

import { ProposalCostTotal } from '../requests/ProposalCostTotal';
import { proposalManagerLabel } from '../roleNames';

import { isComplianceStep } from './complianceCards';

/** A compliance question in the way of submitting: a required one left
 * unanswered, or one whose answer its field refuses (`invalid`), with its
 * place among the questions the form shows (1-based). */
interface MissingAnswer {
  uuid: string;
  description?: string | null;
  position?: number;
  invalid?: boolean;
}

export interface ProposalSidebarProps {
  /** The sections of the form, in its order. */
  steps: StepDefinition[];
  /** Per section, in order: whether it is filled in. */
  completedSteps?: boolean[];
  submitting?: boolean;
  saveAsDraft(): void;
  /** Deleting the draft, for whoever may: shown below Save as draft. */
  deleteAction?: ReactNode;
  isSaving?: boolean;
  /** A picked file is still uploading: saving now would leave it out. */
  uploading?: boolean;
  /** Whether the form holds edits that Save as draft has not sent yet. */
  hasUnsavedChanges?: boolean;
  /** Whether the draft is saved, where it is saved without being asked; in
   * place of the note on unsaved changes. */
  saveStatus?: ReactNode;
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
  /** Why the last submit was refused, where only submitting finds out. */
  refusedSubmit?: string[];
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
  /** The compliance questions shown and still unanswered or refused,
   * listed under Submit so the applicant need not search a long form for
   * them. */
  missingAnswers?: ReadonlyArray<MissingAnswer>;
  /** Called with a missing answer's question when it is picked. */
  onSelectMissingAnswer?(uuid: string): void;
  /** Draws a section's entry in Progress as the page's own router link. */
  renderStepLink?: StepNavProps['renderItem'];
  /** What scrolls the sections, where it is not the window. */
  scrollContainer?: StepNavProps['container'];
  /** Below the actions, such as the terms the applicant agrees to. */
  footer?: ReactNode;
}

// A long list would push Submit and Save as draft out of the sticky
// sidebar: the first few are listed, the rest behind a toggle.
const STILL_NEEDED_SHOWN = 5;

const STILL_NEEDED_HEADING_ID = 'proposal-still-needed';

/** The most steps a form without sections has. */
const SHORT_FORM_STEPS = 5;

/**
 * With more steps, and where the sidebar is sticky, Progress gives up the
 * height the cost summary, Submit and Save as draft need, and scrolls.
 */
const LONG_FORM = {
  column:
    'page-xl:flex page-xl:flex-col page-xl:-mb-4 page-xl:max-h-[max(600px,calc(var(--stepper-sticky-height)-170px))]',
  panel: 'page-xl:min-h-[200px]',
  body: 'page-xl:flex page-xl:flex-col page-xl:min-h-0',
  // An edge with more entries past it has a shadow, drawn as at the edges of
  // a repeating group's table.
  nav: 'page-xl:overflow-y-auto [--scroll-edge:color-mix(in_srgb,var(--shadow-color)_18%,transparent)] dark:[--scroll-edge:color-mix(in_srgb,var(--text-primary)_22%,transparent)] [background:linear-gradient(to_bottom,var(--bg-primary)_30%,transparent)_top/100%_32px_no-repeat_local,linear-gradient(to_top,var(--bg-primary)_30%,transparent)_bottom/100%_32px_no-repeat_local,radial-gradient(farthest-side_at_50%_0,var(--scroll-edge),transparent)_top/100%_12px_no-repeat_scroll,radial-gradient(farthest-side_at_50%_100%,var(--scroll-edge),transparent)_bottom/100%_12px_no-repeat_scroll]',
};

/** Something in the way of submitting: a section, or a question. */
interface NeededItem {
  key: string;
  label: string;
  /** Why it is listed, when "not answered" does not say it. */
  status?: string;
  select(): void;
}

/** What a missing answer is listed as: its question, or its place on the
 * form when the question has no text. */
const missingAnswerLabel = (question: MissingAnswer, index: number): string =>
  question.description?.trim() ||
  translate('Question {number}', { number: question.position ?? index + 1 });

/** Brings the list into view: below xl it follows the whole form. */
const goToStillNeeded = () => {
  const heading = document.getElementById(STILL_NEEDED_HEADING_ID);
  heading?.scrollIntoView?.({ block: 'center' });
  heading?.focus({ preventScroll: true });
};

const StillNeeded = ({ items }: { items: ReadonlyArray<NeededItem> }) => {
  const [expanded, setExpanded] = useState(false);
  const isLong = items.length > STILL_NEEDED_SHOWN;
  const shown =
    isLong && !expanded ? items.slice(0, STILL_NEEDED_SHOWN) : items;
  return (
    <nav
      className="mt-3"
      aria-labelledby={STILL_NEEDED_HEADING_ID}
      data-testid="missing-answers"
    >
      {/* Focusable, for the count by the floating Submit to land on. */}
      <p
        id={STILL_NEEDED_HEADING_ID}
        tabIndex={-1}
        className="text-sm font-semibold text-secondary mb-1 outline-none"
      >
        {translate('Before you can submit')}
      </p>
      <ul className="list-none p-0 m-0 flex flex-col gap-1">
        {shown.map((item) => (
          <li key={item.key}>
            {/* Links like Show all: each takes the applicant there. At
                most two lines each; the full text on hover. */}
            <LinkButton
              onClick={item.select}
              title={item.label}
              className="break-words"
            >
              <span className="line-clamp-2">{item.label}</span>
              {item.status && (
                <span className="block text-xs font-semibold text-danger">
                  {item.status}
                </span>
              )}
            </LinkButton>
          </li>
        ))}
      </ul>
      {isLong && (
        <LinkButton
          className="mt-1"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded
            ? translate('Show fewer')
            : translate('Show all ({count})', { count: items.length })}
        </LinkButton>
      )}
    </nav>
  );
};

/**
 * Beside an application being filled in: its sections and which are complete,
 * what it costs, Submit and Save as draft, and what is still in the way of
 * submitting.
 */
export const ProposalSidebar = (props: ProposalSidebarProps) => {
  const stepStatuses = useStepStatuses({
    steps: props.steps,
    completedSteps: props.completedSteps,
  });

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
  // The backend judged the proposal as last saved: until the edits since are
  // saved, its refusal may name what the form now holds.
  const refusalIsStale = Boolean(serverRefusal) && props.hasUnsavedChanges;

  // What is still needed is listed below Submit, each item linked to its
  // place; the tooltip points there rather than repeating a long list.
  const listsStillNeeded =
    hasIncompleteSteps || (props.missingAnswers?.length ?? 0) > 0;

  const submitErrors = useMemo(() => {
    const reasons: string[] = [];
    if (listsStillNeeded) {
      reasons.push(
        translate('Complete what is listed under "Before you can submit".'),
      );
      if (refusalIsStale) {
        reasons.push(translate('Save your draft to check it again.'));
      } else if (serverRefusal && !props.missingAnswers?.length) {
        // A section says only that it is incomplete; the backend says what
        // it lacks, such as how many documents. Unanswered questions are
        // listed one by one already.
        reasons.push(serverRefusal);
      }
      return reasons;
    }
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
    if (props.uploading) {
      reasons.push(uploadingFilesReason());
    }
    if (serverRefusal) {
      reasons.push(
        refusalIsStale
          ? translate('Save your draft to check it again.')
          : serverRefusal,
      );
    }
    return reasons.length ? reasons : undefined;
  }, [
    listsStillNeeded,
    props.missingAnswers,
    hasIncompleteSteps,
    incompleteRequiredSteps,
    props.hasValidationErrors,
    props.uploading,
    serverRefusal,
    refusalIsStale,
  ]);

  // The sections first, in the form's order, then the questions. The
  // compliance sections are left to their own questions when they are listed.
  const { onSelectStep, missingAnswers, onSelectMissingAnswer } = props;
  const stillNeeded = useMemo<NeededItem[]>(() => {
    const questions = missingAnswers || [];
    const sections = incompleteRequiredSteps
      .filter((step) => !(isComplianceStep(step.id) && questions.length))
      .map((step) => ({
        key: `step:${step.id}`,
        label: step.label,
        status: translate('Incomplete'),
        select: () => onSelectStep?.(step.id),
      }));
    return [
      ...sections,
      ...questions.map((question, index) => ({
        key: `question:${question.uuid}`,
        label: missingAnswerLabel(question, index),
        status: question.invalid ? translate('Invalid answer') : undefined,
        select: () => onSelectMissingAnswer?.(question.uuid),
      })),
    ];
  }, [
    incompleteRequiredSteps,
    missingAnswers,
    onSelectStep,
    onSelectMissingAnswer,
  ]);

  const longForm =
    props.steps.length > SHORT_FORM_STEPS ? LONG_FORM : undefined;

  return (
    <>
      <div className={longForm?.column}>
        <Panel
          title={translate('Progress')}
          cardBordered
          className={cn('mb-4', longForm?.panel)}
          bodyClassName={longForm?.body}
        >
          <StepNav
            steps={stepStatuses}
            onSelect={props.onSelectStep}
            className={longForm?.nav}
            renderItem={props.renderStepLink}
            container={props.scrollContainer}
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
      </div>
      {props.editable && (
        <>
          {props.canSubmitProposal === false ? (
            <p className="text-quaternary mb-0" data-testid="submit-by-manager">
              {translate('Only the {manager} can submit the proposal.', {
                manager: proposalManagerLabel(),
              })}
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
                props.uploading ||
                hasIncompleteSteps ||
                props.hasValidationErrors ||
                Boolean(serverRefusal)
              }
              errors={submitErrors}
              floatingNote={
                stillNeeded.length > 0 && (
                  <LinkButton
                    onClick={goToStillNeeded}
                    className="block w-full mt-1 rounded-md bg-card px-2 py-1 text-center shadow-sm"
                  >
                    {translate('Still needed: {count}', {
                      count: stillNeeded.length,
                    })}
                  </LinkButton>
                )
              }
            />
          )}

          {props.refusedSubmit?.length > 0 && (
            <AlertItem
              variant="error"
              className="mt-1.5"
              title={translate('Not submitted')}
              body={props.refusedSubmit.join(' ')}
              data-testid="refused-submit"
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
              props.uploading ||
              !props.hasUnsavedChanges ||
              props.hasRefusedValues
            }
            disabledReason={
              props.submitting
                ? translate('Saving draft...')
                : props.uploading
                  ? uploadingFilesReason()
                  : !props.hasUnsavedChanges
                    ? translate('No unsaved changes')
                    : translate('Correct the fields marked as invalid.')
            }
            pending={props.isSaving}
            size="lg"
          />
          {/* After both actions, so a long list never pushes them out of view. */}
          {stillNeeded.length > 0 && <StillNeeded items={stillNeeded} />}
          {props.saveStatus}
          {!props.saveStatus && props.hasUnsavedChanges && !props.isSaving && (
            <p className="flex items-center justify-center gap-1 text-warning text-sm mt-1.5 mb-0">
              <WarningCircleIcon size={16} weight="bold" />
              {translate('You have unsaved changes')}
            </p>
          )}
          {props.deleteAction}
          {props.footer}
        </>
      )}
    </>
  );
};
