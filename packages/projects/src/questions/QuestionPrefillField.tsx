import { SelectGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';

import { questionOfForm, useEarlierQuestions } from './earlierForms';
import { answersHiddenFromApplicant, canPrefill } from './questionTypes';
import { ChecklistQuestionForm } from './types';

/**
 * The question of an earlier step's form whose answer this question starts
 * from. Offered where the page names such forms, and wherever one is set, for
 * it to be cleared.
 */
export const QuestionPrefillField = ({
  values,
  hidden,
}: {
  values: ChecklistQuestionForm;
  // Whether the question's answers are kept from the applicant.
  hidden: boolean;
}) => {
  const { data: earlier, isLoading } = useEarlierQuestions('prefills');
  const { question_type: type, prefill_from: chosen } = values;
  const getOptions = () => {
    const fitting = earlier.flatMap(({ form, questions }) =>
      questions
        .filter(
          (question) =>
            !question.parent &&
            canPrefill(type, question.question_type) &&
            // What the applicant may not read never starts their answer.
            (hidden || !answersHiddenFromApplicant(question, questions)),
        )
        .map((question) => ({
          value: question.uuid,
          label: questionOfForm(question.description, form.name),
        })),
    );
    if (!chosen || fitting.some(({ value }) => value === chosen)) {
      return fitting;
    }
    const known = earlier
      .flatMap(({ questions }) => questions)
      .find((question) => question.uuid === chosen);
    return [
      ...fitting,
      {
        value: chosen,
        label: known?.description ?? translate('A question of another form'),
        unfit: Boolean(known),
      },
    ];
  };
  const options = getOptions();

  if (isLoading || !options.length) {
    return null;
  }
  return (
    <SelectGroup
      name="prefill_from"
      options={options}
      simpleValue
      isClearable
      placeholder={translate('None')}
      // The field checks its value again once a change of type makes it unfit.
      key={options.some((option) => 'unfit' in option && option.unfit) ? 1 : 0}
      validate={(value) =>
        options.some(
          (option) =>
            option.value === value && 'unfit' in option && option.unfit,
        )
          ? translate(
              'The answer to this question does not fit here. Choose another question or clear the field.',
            )
          : undefined
      }
      label={translate('Fill in from an earlier step')}
      description={translate(
        'An unanswered question starts from the answer given at that step. Whoever fills in the form can change it before they save. A choice is matched by the text of its option.',
      )}
      space={4}
    />
  );
};
