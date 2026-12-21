import { FC, useLayoutEffect, useMemo, useRef } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  ChecklistQuestion,
  FormQuestionsContext,
  getDependencyCheck,
  getVisibleQuestions,
} from 'waldur-projects';
import { AccordionCard, cn, StepCard } from 'waldur-ui';

import { complianceFieldName } from '../stepForm/answers';

import { COMPLIANCE_STEP, ComplianceCard } from './complianceCards';
import {
  ComplianceHeaderContent,
  ComplianceQuestions,
} from './ComplianceQuestions';

/**
 * Opens a text card that an answer gives a question: the applicant had its
 * text in view, and a card with questions starts folded.
 */
const useKeepTextOpen = (
  textOnly: boolean,
  values: Record<string, unknown>,
  open: () => void,
) => {
  const wasText = useRef(false);
  useLayoutEffect(() => {
    if (wasText.current && !textOnly) open();
    // The card is first drawn before the form holds the saved answers, as text
    // only where one of them shows a question: that is not the applicant's.
    wasText.current =
      textOnly &&
      Object.keys(values).some((name) => name.startsWith('compliance_'));
  });
};

// A long heading wraps and leaves the answered count on its line, where there
// is room for both. On a phone the count wraps too, and the heading keeps half
// of the width.
const HEADER_LAYOUT = cn(
  '[&>[data-slot=accordion-card-header]>button]:min-w-1/2',
  '[&>[data-slot=accordion-card-header]>button]:wrap-anywhere',
  'page-sm:[&>[data-slot=accordion-card-header]>div]:shrink-0',
  '[&>[data-slot=accordion-card-header]_svg]:shrink-0',
);

interface CardState {
  /** The form's answers. */
  values: Record<string, unknown>;
  /** What refuses an answer, per field (see answerErrors). */
  answerErrors?: Record<string, unknown>;
  isCompleted: boolean;
  isRequired?: boolean;
  isOpen: boolean;
  onToggle: (isOpen: boolean) => void;
}

/**
 * One card of a call's form that has sections: a section, or a run of
 * questions outside any section.
 */
export const ComplianceCardView: FC<CardState & { card: ComplianceCard }> = ({
  card,
  values,
  answerErrors,
  isCompleted,
  isRequired,
  isOpen,
  onToggle,
}) => {
  useKeepTextOpen(card.textOnly, values, () => onToggle(true));
  const questions = (
    // A sum finds its inputs among the whole form's questions.
    <FormQuestionsContext.Provider value={card.formQuestions}>
      <ComplianceQuestions
        questions={card.items}
        meetsDependencies={card.meetsDependencies}
      />
    </FormQuestionsContext.Provider>
  );
  // Text only: nothing to fold away or count.
  if (card.textOnly) {
    return (
      <StepCard
        id={card.id}
        title={card.title}
        subtitle={
          card.subtitle && (
            <span className="text-quaternary">{card.subtitle}</span>
          )
        }
        className={cn(
          'wrap-anywhere',
          !card.items.length &&
            '[&>[data-slot=card-header]]:border-b-0 [&>[data-slot=card-content]]:hidden',
        )}
      >
        {questions}
      </StepCard>
    );
  }
  return (
    <AccordionCard
      id={card.id}
      title={card.title}
      subtitle={card.subtitle}
      className={HEADER_LAYOUT}
      isOpen={isOpen}
      onToggle={onToggle}
      actions={
        <ComplianceHeaderContent
          questions={card.items}
          meetsDependencies={card.meetsDependencies}
          values={values}
          answerErrors={answerErrors}
          isCompleted={isCompleted}
          isRequired={isRequired}
        />
      }
    >
      {questions}
    </AccordionCard>
  );
};

/** The single card of a call's form without sections. */
export const ComplianceFormCard: FC<
  CardState & { questions: ChecklistQuestion[] }
> = ({
  questions,
  values,
  answerErrors,
  isCompleted,
  isRequired,
  isOpen,
  onToggle,
}) => {
  // The visible questions; a repeating group's questions are shown by the
  // same answers, in every row at once.
  const { visibleQuestions, meetsDependencies } = useMemo(
    () => ({
      visibleQuestions: getVisibleQuestions(
        questions,
        complianceFieldName,
        values,
      ),
      meetsDependencies: getDependencyCheck(
        questions,
        complianceFieldName,
        values,
      ),
    }),
    [questions, values],
  );
  return (
    <AccordionCard
      id={COMPLIANCE_STEP}
      title={translate('Application form')}
      subtitle={translate(
        'Additional questions may appear based on your answers.',
      )}
      isOpen={isOpen}
      onToggle={onToggle}
      actions={
        <ComplianceHeaderContent
          questions={visibleQuestions}
          meetsDependencies={meetsDependencies}
          values={values}
          answerErrors={answerErrors}
          isCompleted={isCompleted}
          isRequired={isRequired}
        />
      }
    >
      <ComplianceQuestions
        questions={visibleQuestions}
        meetsDependencies={meetsDependencies}
      />
    </AccordionCard>
  );
};
