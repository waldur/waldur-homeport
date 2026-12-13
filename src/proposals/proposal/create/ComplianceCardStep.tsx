import { FC, useLayoutEffect, useRef } from 'react';

import { AccordionCard, cn, StepCard } from 'waldur-ui';
import { StepComponentProps } from 'waldur-wizard';

import { ComplianceCard } from './complianceCards';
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

/**
 * One card of a call's form that has sections: a section, or a run of
 * questions outside any section.
 */
export const ComplianceCardStep: FC<StepComponentProps> = ({ id, params }) => {
  const card: ComplianceCard = params.card;
  useKeepTextOpen(card.textOnly, params.values, () => params.onToggle(true));
  const questions = (
    <ComplianceQuestions
      questions={card.items}
      meetsDependencies={card.meetsDependencies}
    />
  );
  // Text only: nothing to fold away or count.
  if (card.textOnly) {
    return (
      <StepCard
        id={id}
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
      id={id}
      title={card.title}
      subtitle={card.subtitle}
      className={HEADER_LAYOUT}
      isOpen={params.isOpen}
      onToggle={params.onToggle}
      actions={
        <ComplianceHeaderContent
          questions={card.items}
          meetsDependencies={card.meetsDependencies}
          values={params.values}
          answerErrors={params.answerErrors}
          isCompleted={params.isCompleted}
          isRequired={params.isRequired}
        />
      }
    >
      {questions}
    </AccordionCard>
  );
};
