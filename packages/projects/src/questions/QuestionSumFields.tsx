import { useMemo } from 'react';
import { SelectGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';

import { toHexUuid } from './groupColumnRules';
import { useChecklistQuestions } from './QuestionGroupFields';
import { sumInputProblem } from './questionSums';

/**
 * The questions a NUMBER question adds up (``sum_of``). Its answer is then
 * worked out from theirs whenever one of them is saved, and the person
 * filling in the form cannot give it.
 */
export const QuestionSumFields = ({
  checklistUuid,
  questionUuid,
}: {
  checklistUuid?: string;
  // The saved question edited, which cannot add itself up.
  questionUuid?: string;
}) => {
  const questions = useChecklistQuestions(checklistUuid);
  const options = useMemo(
    () =>
      (questions || []).flatMap((question) => {
        const problem = sumInputProblem(question, questionUuid, questions);
        if (problem === null) return [];
        const value = toHexUuid(question.uuid) ?? question.uuid;
        if (problem === 'not-a-number-option') {
          return [
            {
              value,
              label: translate(
                '{question} (each of its options must be a number)',
                { question: question.description },
              ),
              isDisabled: true,
            },
          ];
        }
        if (problem === 'cycle') {
          return [
            {
              value,
              label: translate('{question} (it adds up this question)', {
                question: question.description,
              }),
              isDisabled: true,
            },
          ];
        }
        return [{ value, label: question.description }];
      }),
    [questions, questionUuid],
  );
  return (
    <SelectGroup
      name="sum_of"
      options={options}
      simpleValue
      isMulti
      isClearable
      label={translate('Sum of')}
      help={translate(
        'The answer is the sum of the answers to these questions, worked out whenever one of them is saved; it cannot be given directly. A single choice adds the number its option stands for. Leave empty for a question answered as usual.',
      )}
      space={4}
    />
  );
};
