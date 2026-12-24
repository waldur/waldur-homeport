import { FC } from 'react';
import { TechnicalAssessmentAnswer } from 'waldur-js-client';
import { PropertyItem, PropertyList } from 'waldur-ui';

import { StepAnswerValue } from './StepAnswerValue';

/**
 * The answers given in a step's form, each under its question, read-only.
 * Questions left without an answer are not listed, and nothing is drawn when
 * none has one.
 */
export const StepAnswerList: FC<{
  answers?: TechnicalAssessmentAnswer[] | null;
}> = ({ answers }) => {
  const given = (answers ?? []).filter((answer) => answer.answer_display);
  if (!given.length) return null;
  return (
    <PropertyList variant="summary" stacked valueClass="whitespace-pre-line">
      {given.map((answer) => (
        <PropertyItem
          key={answer.question_uuid}
          label={answer.question_description}
          value={<StepAnswerValue answer={answer} />}
        />
      ))}
    </PropertyList>
  );
};
