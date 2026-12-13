import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { getAllPages } from 'waldur-api-client';
import { NumberGroup, SelectGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { checklistsAdminQuestionsList } from 'waldur-js-client';

import { AnsweredFields } from './AnsweredFields';
import { useAnsweredLock } from './answeredLock';
import { getGroupChildren } from './columnRules';
import { UI_STALE_TIME } from './constants';
import { QuestionGroupRuleFields } from './QuestionGroupRuleFields';
import { isDisplayOnlyQuestionType } from './questionTypes';
import { ChecklistQuestionForm } from './types';

const isBlank = (value) =>
  value === null || value === undefined || value === '';

// Either bound may be left out; equal bounds are allowed, as on the server.
const notBelowMinItems = (value, allValues) =>
  !isBlank(value) &&
  !isBlank(allValues.min_items) &&
  Number(value) < Number(allValues.min_items)
    ? translate('Maximum rows cannot be less than the minimum rows.')
    : undefined;

/** Every question of a checklist, once loaded. */
export const useChecklistQuestions = (
  checklistUuid: string | undefined,
  { fresh = false }: { fresh?: boolean } = {},
) => {
  // Shares its cache with the visibility tab, which lists the same questions.
  const { data } = useQuery({
    queryKey: ['ChecklistQuestions', checklistUuid],
    queryFn: () =>
      // Every page: a group or condition may sit past the first one.
      getAllPages((page) =>
        checklistsAdminQuestionsList({
          query: { checklist_uuid: checklistUuid, page },
        }),
      ),
    staleTime: UI_STALE_TIME,
    enabled: Boolean(checklistUuid),
    ...(fresh ? { refetchOnMount: 'always' as const } : {}),
  });
  return data;
};

/** The questions of a checklist of ``questionType``, as select options. */
const useChecklistQuestionsOfType = (
  checklistUuid: string | undefined,
  questionType: string,
) => {
  const data = useChecklistQuestions(checklistUuid);
  return useMemo(
    () =>
      (data || [])
        .filter((question) => question.question_type === questionType)
        .map((question) => ({
          value: question.uuid,
          label: question.description,
        })),
    [data, questionType],
  );
};

/**
 * A repeating group's row bounds and rules across rows, or, for any other
 * question, the group it is answered in, once per row; and the section a
 * question is shown under.
 */
export const QuestionGroupFields = ({
  values,
  checklistUuid,
  questionUuid,
}: {
  values: ChecklistQuestionForm;
  checklistUuid?: string;
  // The question edited; a new one has no questions of its own yet.
  questionUuid?: string;
}) => {
  const questions = useChecklistQuestions(checklistUuid);
  const lock = useAnsweredLock();
  const groupChildren = useMemo(
    () => getGroupChildren(questions, questionUuid),
    [questions, questionUuid],
  );
  const groups = useChecklistQuestionsOfType(checklistUuid, 'repeating_group');
  const sections = useChecklistQuestionsOfType(checklistUuid, 'section');
  // A question in a repeating group follows its group into a section, and
  // sections do not nest.
  const sectionField =
    sections.length && !values.parent && values.question_type !== 'section' ? (
      <SelectGroup
        name="section"
        options={sections}
        simpleValue
        isClearable
        label={translate('Section')}
        help={translate(
          'Show this under a section heading. Hiding the section hides it too.',
        )}
        space={4}
      />
    ) : null;
  if (values.question_type === 'repeating_group') {
    return (
      <>
        <AnsweredFields>
          <NumberGroup
            name="min_items"
            placeholder="0"
            min={0}
            label={translate('Minimum rows')}
            space={4}
          />
          <NumberGroup
            name="max_items"
            min={1}
            label={translate('Maximum rows')}
            validate={notBelowMinItems}
            space={4}
          />
          {/* Rules name the group's questions: wait for them to load. */}
          {(!questionUuid || questions) && (
            <QuestionGroupRuleFields
              values={values}
              groupChildren={groupChildren}
            />
          )}
        </AnsweredFields>
        {sectionField}
      </>
    );
  }
  return (
    <>
      {groups.length > 0 &&
        !isDisplayOnlyQuestionType(values.question_type) &&
        !values.section && (
          <SelectGroup
            name="parent"
            options={groups}
            simpleValue
            isClearable
            disabled={lock.answers}
            label={translate('Repeating group')}
            help={translate(
              'Ask this question once per row of a repeating group. Leave empty to ask it on its own.',
            )}
            space={4}
          />
        )}
      {sectionField}
    </>
  );
};
