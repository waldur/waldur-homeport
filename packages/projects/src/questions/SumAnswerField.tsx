import { get } from 'es-toolkit/compat';
import { createContext, FC, useContext } from 'react';
import { useFormState } from 'react-final-form';
import { translate } from 'waldur-i18n-runtime';
import { FormText, Input } from 'waldur-ui';

import { toHexUuid } from './groupColumnRules';
import { sumOfAnswers } from './questionSums';

interface SumQuestion {
  uuid: string;
  question_type: string;
  description?: string | null;
  sum_of?: string[];
  question_options?: ReadonlyArray<{ uuid: string; label: string }>;
}

/** The questions of the form shown, for a sum to find its inputs among. */
export const FormQuestionsContext = createContext<
  ReadonlyArray<SumQuestion> | undefined
>(undefined);

/** Whether ``question`` holds the sum of other questions of its form. */
export const isSumQuestion = (question: object) => {
  const inputs = (question as { sum_of?: unknown }).sum_of;
  return Array.isArray(inputs) && inputs.length > 0;
};

/** The number a sum shows: as the server stores it, without trailing
 * zeros. */
const formatSum = (value: unknown) => {
  if (value === null || value === undefined || value === '') return '';
  const number = Number(value);
  return Number.isFinite(number) ? String(number) : String(value);
};

/**
 * A sum's answer, read-only: the sum of its inputs as they stand in the form,
 * so that it follows them as they are answered. As on the server, an input
 * the form does not show adds nothing. The server works the sum out again
 * on saving. Outside a form that says what its questions are, the stored
 * sum is shown.
 *
 * Its field is never changed here, so the form sends nothing for it.
 */
export const SumAnswerField: FC<{
  question: SumQuestion;
  name: string;
}> = ({ question, name }) => {
  const questions = useContext(FormQuestionsContext);
  const { values } = useFormState({ subscription: { values: true } });
  const wanted = new Set((question.sum_of || []).map(toHexUuid));
  // The inputs the form shows.
  const inputs = (questions || []).filter((candidate) =>
    wanted.has(toHexUuid(candidate.uuid)),
  );
  // An input's field is named as this one, with its own UUID.
  const fieldOf = (input: SumQuestion) =>
    name.replace(question.uuid, input.uuid);
  const value = questions
    ? sumOfAnswers(inputs, (input) => get(values, fieldOf(input)))
    : get(values, name);
  const names = inputs.map((input) => input.description).join(', ');
  return (
    <>
      <Input
        value={formatSum(value)}
        readOnly
        disabled
        placeholder={translate('Worked out from the answers')}
        aria-label={question.description || undefined}
        data-testid="sum-answer"
      />
      <FormText as="div" variant="muted" data-testid="sum-answer-hint">
        {names
          ? translate('The sum of: {questions}.', { questions: names })
          : translate('The sum of other questions of this form.')}
      </FormText>
    </>
  );
};
