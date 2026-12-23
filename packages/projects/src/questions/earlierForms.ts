import { useQueries } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import { getAllPages } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import { checklistsAdminQuestionsList, QuestionAdmin } from 'waldur-js-client';

import { UI_STALE_TIME } from './constants';

/**
 * A form filled in before the one being edited: the call's application form,
 * or an earlier step's. The questions of the edited form may read its answers.
 */
export interface EarlierForm {
  /** The form's checklist. */
  uuid: string;
  /** What to call it: the step's name, or "Application form". */
  name: string;
  /** Whether a question may be shown on an answer given in it. */
  conditions: boolean;
  /** Whether a question may start from an answer given in it. */
  prefills: boolean;
}

/** A question of another form, named with the form it is asked in. */
export const questionOfForm = (question: string, form: string) =>
  translate('{question} ({form})', { question, form });

export const NO_EARLIER_FORMS: EarlierForm[] = [];

export const EarlierFormsContext =
  createContext<EarlierForm[]>(NO_EARLIER_FORMS);

export interface EarlierQuestions {
  form: EarlierForm;
  questions: QuestionAdmin[];
}

/**
 * The questions of the earlier forms the page gives (see EarlierForm), those
 * read for conditions or for pre-filling.
 */
export const useEarlierQuestions = (
  use: 'conditions' | 'prefills',
  enabled = true,
) => {
  const forms = useContext(EarlierFormsContext).filter((form) => form[use]);
  const queries = useQueries({
    queries: forms.map((form) => ({
      // Shares its cache with the form's own editor.
      queryKey: ['ChecklistQuestions', form.uuid],
      queryFn: () =>
        getAllPages((page) =>
          checklistsAdminQuestionsList({
            query: { checklist_uuid: form.uuid, page },
          }),
        ),
      staleTime: UI_STALE_TIME,
      enabled,
    })),
  });
  return {
    data: forms.flatMap((form, index): EarlierQuestions[] =>
      queries[index].data ? [{ form, questions: queries[index].data }] : [],
    ),
    isLoading: queries.some((query) => query.isLoading),
    isError: queries.some((query) => query.isLoadingError),
    refetch: () => Promise.all(queries.map((query) => query.refetch())),
  };
};
