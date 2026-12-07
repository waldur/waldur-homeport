import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { checklistsAdminQuestionsList } from 'waldur-js-client';

import { getAllPages } from '@/core/api';
import { UI_STALE_TIME } from '@/core/constants';
import { NumberGroup, SelectGroup } from '@/form';
import { translate } from '@/i18n';
import { ChecklistQuestionForm } from '@/marketplace-checklist/types';

const isBlank = (value) =>
  value === null || value === undefined || value === '';

// Either bound may be left out; equal bounds are allowed, as on the server.
const notBelowMinItems = (value, allValues) =>
  !isBlank(value) &&
  !isBlank(allValues.min_items) &&
  Number(value) < Number(allValues.min_items)
    ? translate('Maximum rows cannot be less than the minimum rows.')
    : undefined;

/** The groups of a checklist a question may be placed in. */
const useRepeatingGroups = (checklistUuid?: string) => {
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
  });
  return useMemo(
    () =>
      (data || [])
        .filter((question) => question.question_type === 'repeating_group')
        .map((question) => ({
          value: question.uuid,
          label: question.description,
        })),
    [data],
  );
};

/**
 * A repeating group's row bounds, or, for any other question, the group it
 * is answered in, once per row.
 */
export const QuestionGroupFields = ({
  values,
  checklistUuid,
}: {
  values: ChecklistQuestionForm;
  checklistUuid?: string;
}) => {
  const groups = useRepeatingGroups(checklistUuid);
  if (values.question_type === 'repeating_group') {
    return (
      <>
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
      </>
    );
  }
  if (!groups.length) {
    return null;
  }
  return (
    <SelectGroup
      name="parent"
      options={groups}
      simpleValue
      isClearable
      label={translate('Repeating group')}
      help={translate(
        'Ask this question once per row of a repeating group. Leave empty to ask it on its own.',
      )}
      space={4}
    />
  );
};
