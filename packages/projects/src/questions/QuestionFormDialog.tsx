import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isEqual } from 'es-toolkit';
import { FC, ReactNode, useMemo, useRef, useState } from 'react';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import {
  Checklist,
  checklistsAdminQuestionDependenciesCreate,
  checklistsAdminQuestionDependenciesDestroy,
  checklistsAdminQuestionDependenciesList,
  checklistsAdminQuestionDependenciesPartialUpdate,
  checklistsAdminQuestionOptionsCreate,
  checklistsAdminQuestionOptionsDestroy,
  checklistsAdminQuestionOptionsPartialUpdate,
  checklistsAdminQuestionsCreate,
  checklistsAdminQuestionsPartialUpdate,
  onboardingQuestionMetadataCreate,
  onboardingQuestionMetadataDestroy,
  onboardingQuestionMetadataList,
  onboardingQuestionMetadataUpdate,
  QuestionAdmin,
  QuestionAdminRequest,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { LoadingErred, useModal } from 'waldur-ui';

import {
  AnsweredLock,
  AnsweredLockContext,
  NO_ANSWERED_LOCK,
} from './answeredLock';
import { getGroupChildren, toColumnRulesBody } from './columnRules';
import { CHECKLIST_TABLE_ID, STALE_TIME } from './constants';
import { toCountLimit } from './countLimits';
import {
  EarlierForm,
  EarlierFormsContext,
  NO_EARLIER_FORMS,
} from './earlierForms';
import { EditorLoading } from './EditorLoading';
import { shouldRemoveOnboardingMetadata } from './onboardingMetadata';
import { isPdfOnly } from './pdfOnly';
import { QuestionForm } from './QuestionForm';
import { useChecklistQuestions } from './QuestionGroupFields';
import { questionMessages } from './questionMessages';
import {
  AUTOFILL_QUESTION_TYPES,
  canHideFromApplicant,
  isCallFormChecklistType,
  isDisplayOnlyQuestionType,
  PREFILL_QUESTION_TYPES,
  RANGE_QUESTION_TYPES,
  TEXT_LENGTH_QUESTION_TYPES,
} from './questionTypes';
import { AtLeast, ChecklistQuestionForm } from './types';

interface QuestionFormDialogProps {
  resolve: {
    checklist: AtLeast<Checklist, 'uuid' | 'url'>;
    question?: QuestionAdmin;
  };
  initialValues?: ChecklistQuestionForm;
}

interface QuestionEditorProps {
  checklist: AtLeast<Checklist, 'uuid' | 'url'>;
  question?: QuestionAdmin;
  initialValues?: ChecklistQuestionForm;
  layout?: 'dialog' | 'panel';
  // In place of "Add question", "Edit section" and the like.
  title?: string;
  // After a save, unless "Create another" keeps the form open.
  onDone(): void;
  // The panel's Cancel and Escape.
  onCancel?(): void;
  onDirtyChange?(dirty: boolean): void;
  // Told the form's values as they are edited, saved or not.
  onValuesChange?(values: ChecklistQuestionForm): void;
  panelActions?: ReactNode;
  // Each stored question, so the page can show it at once.
  onSaved?(question: QuestionAdmin): void;
  // What a form people have answered keeps; nothing by default.
  answeredLock?: AnsweredLock;
  // The forms filled in before this one, whose answers its questions may
  // read; none by default, as outside a call no step is known.
  earlierForms?: EarlierForm[];
}

type Condition = ChecklistQuestionForm['conditions'][number];

/** A condition as the server takes it. */
const toConditionBody = ({
  depends_on_question,
  operator,
  required_answer_value,
}: Condition) => ({ depends_on_question, operator, required_answer_value });

const toBound = (value) =>
  value === null || value === undefined || value === '' ? null : value;

const toCount = (value) => (toBound(value) === null ? null : Number(value));

const withoutUndefined = <T extends object>(values: T): Partial<T> =>
  Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<T>;

/** The fields of ``body`` that differ from ``opened``. */
const changedFields = <T extends object>(
  body: T,
  opened: Record<string, unknown>,
): Partial<T> =>
  Object.fromEntries(
    Object.entries(body).filter(
      ([key, value]) => !(key in opened) || !isEqual(value, opened[key]),
    ),
  ) as Partial<T>;

/** The question editor, as a dialog of its own or a panel beside a page. */
export const QuestionEditor: FC<QuestionEditorProps> = ({
  checklist,
  question,
  initialValues,
  layout = 'dialog',
  title,
  onDone,
  onCancel,
  onDirtyChange,
  onValuesChange,
  panelActions,
  onSaved,
  answeredLock = NO_ANSWERED_LOCK,
  earlierForms = NO_EARLIER_FORMS,
}) => {
  const { showSuccess, showErrorResponse } = useNotify();
  const queryClient = useQueryClient();
  // The group's questions, which its rules across rows name (the general
  // tab loads the same list).
  // Fetched afresh on opening: a rule naming a question missing from the
  // list is dropped on save, so the list must not miss a question that was
  // added meanwhile.
  const checklistQuestions = useChecklistQuestions(checklist?.uuid, {
    fresh: true,
  });

  // Load question dependencies (For edit mode - visibility tab)
  const {
    data: deps,
    isLoading: isLoadingDeps,
    error: errorDeps,
    refetch: refetchDeps,
  } = useQuery({
    queryKey: ['QuestionDeps', question?.uuid],
    queryFn: () =>
      question?.uuid
        ? getAllPages((page) =>
            checklistsAdminQuestionDependenciesList({
              query: {
                question_uuid: question.uuid,
                page,
                page_size: MAX_PAGE_SIZE,
              },
            }),
          )
        : null,
    staleTime: STALE_TIME,
  });

  // Load onboarding metadata (For edit mode - if checklist is onboarding type)
  const isOnboardingChecklist =
    checklist?.checklist_type === 'onboarding_customer' ||
    checklist?.checklist_type === 'onboarding_intent';

  const {
    data: onboardingMetadata,
    isLoading: isLoadingMetadata,
    error: errorMetadata,
    refetch: refetchMetadata,
  } = useQuery({
    queryKey: ['OnboardingMetadata', question?.uuid],
    queryFn: () =>
      question?.uuid && isOnboardingChecklist
        ? onboardingQuestionMetadataList({
            query: { question_uuid: question.uuid },
          }).then((response) => response.data[0] || null)
        : null,
    staleTime: STALE_TIME,
    enabled: Boolean(question?.uuid) && isOnboardingChecklist,
  });

  const initialValuesWithDeps = useMemo<ChecklistQuestionForm>(() => {
    let values = initialValues;

    // Add dependencies
    if (deps?.length) {
      values = {
        ...values,
        conditions: deps.map((dep) => ({
          uuid: dep.uuid,
          depends_on_question: dep.depends_on_question,
          operator: dep.operator,
          required_answer_value: dep.required_answer_value,
          depends_on_question_name: dep.depends_on_question_name,
        })),
      };
    }

    // Add onboarding metadata
    if (onboardingMetadata) {
      values = {
        ...values,
        maps_to_customer_field: onboardingMetadata.maps_to_customer_field || '',
        intent_field: onboardingMetadata.intent_field || '',
      };
    }

    return values;
  }, [initialValues, deps, onboardingMetadata]);

  // Store the question if it saved, to avoid recreating it if there is an error with options, deps or conditions.
  const [savedQuestion, setSavedQuestion] = useState<QuestionAdmin>(null);
  // Conditions deleted by a save that failed later, not to be deleted again
  // when it is retried.
  const deletedConditions = useRef(new Set<string>());
  const isEdit = Boolean(question?.uuid);

  // FIX THIS: complete the function - user guidance and trigger remained
  /** The question as ``formData`` describes it, for the server. */
  const toBody = (formData: ChecklistQuestionForm) => {
    // A title, instructions or section takes no answer: never required,
    // never reviewed.
    const displayOnly = isDisplayOnlyQuestionType(formData.question_type);
    const body: QuestionAdminRequest = {
      checklist: checklist.url,
      description: formData.description,
      user_guidance: formData.user_guidance,
      question_type: formData.question_type,
      // The server refuses null here: an empty list is "no trigger".
      review_answer_value: displayOnly ? [] : formData.review_answer_value,
      required: displayOnly ? false : formData.required || false,
      order: formData.order,
    };
    if (displayOnly) {
      // Clear what the question kept from an earlier type: the server
      // refuses a layout element with a review trigger or answer guidance.
      body.operator = '';
      body.always_requires_review = false;
      body.guidance_operator = '';
      body.guidance_answer_value = null;
      body.always_show_guidance = true;
    }

    if (RANGE_QUESTION_TYPES.includes(formData.question_type)) {
      // A bound of 0 is a bound; only an empty field means none.
      body.min_value = toBound(formData.min_value);
      body.max_value = toBound(formData.max_value);
    }

    // Kept only on their own types: the server refuses them anywhere else.
    const textLength = TEXT_LENGTH_QUESTION_TYPES.includes(
      formData.question_type,
    );
    body.min_length = textLength ? toCount(formData.min_length) : null;
    body.max_length = textLength ? toCount(formData.max_length) : null;
    body.integer_only =
      formData.question_type === 'number' && Boolean(formData.integer_only);

    if (formData.question_type === 'likert') {
      body.likert_scale_length = formData.likert_scale_length ?? 5;
      body.likert_low_label = formData.likert_low_label || '';
      body.likert_high_label = formData.likert_high_label || '';
      body.likert_allow_na = Boolean(formData.likert_allow_na);
    }

    if (formData.question_type === 'rich_text') {
      body.rich_text_char_limit = formData.rich_text_char_limit
        ? Number(formData.rich_text_char_limit)
        : null;
      body.rich_text_toolbar_level =
        formData.rich_text_toolbar_level ?? 'standard';
    }

    // A page limit stays only on a file question (see below): the server
    // refuses one kept from before the type changed.
    body.max_pdf_pages = null;
    if (['file', 'multiple_files'].includes(formData.question_type)) {
      body.allowed_file_types = formData.allowed_file_types ?? [];
      body.allowed_mime_types = formData.allowed_mime_types ?? [];
      body.max_file_size_mb = formData.max_file_size_mb
        ? Number(formData.max_file_size_mb)
        : null;
      // max_files_count is only valid for multiple_files (backend rejects it for file).
      body.max_files_count =
        formData.question_type === 'multiple_files' && formData.max_files_count
          ? Number(formData.max_files_count)
          : null;
      // The server takes a page limit only on a question that accepts PDF
      // files alone.
      body.max_pdf_pages =
        isPdfOnly(body.allowed_file_types, body.allowed_mime_types) &&
        formData.max_pdf_pages
          ? Number(formData.max_pdf_pages)
          : null;
    }

    // Counts are kept only on their own type, and a minimum only on a
    // required question: the server refuses them anywhere else.
    const isMultiSelect = formData.question_type === 'multi_select';
    body.min_selections =
      isMultiSelect && formData.required
        ? toCountLimit(formData.min_selections)
        : null;
    body.max_selections = isMultiSelect
      ? toCountLimit(formData.max_selections)
      : null;
    body.min_files_count =
      formData.question_type === 'multiple_files' && formData.required
        ? toCountLimit(formData.min_files_count)
        : null;
    // The server checks a minimum of options against the options it holds,
    // and this save may add some only after the question: a minimum above
    // those is set once the options are saved.
    const minSelections = body.min_selections;
    const storedOptions = (savedQuestion || question)?.question_options;
    const deferMinSelections =
      isEdit &&
      minSelections !== null &&
      minSelections > (storedOptions?.length ?? 0);
    if (deferMinSelections) {
      // Left out rather than cleared, so that the stored minimum holds until
      // the new one is set: it is below the stored options, and so below the
      // new maximum as well.
      delete body.min_selections;
    }

    if (formData.question_type === 'repeating_group') {
      body.parent = null;
      body.min_items = toCount(formData.min_items);
      body.max_items = toCount(formData.max_items);
      // Sent in full, an empty list clearing them. A new group has no
      // questions for them to name yet.
      Object.assign(
        body,
        toColumnRulesBody(
          formData,
          checklistQuestions
            ? getGroupChildren(checklistQuestions, question?.uuid)
            : undefined,
        ),
      );
    } else {
      body.parent = formData.parent || null;
      body.min_items = null;
      body.max_items = null;
      // Rules kept from when it was a group would stop the save, and this
      // form shows nothing to clear them with.
      body.column_totals = [];
      body.unique_columns = [];
    }
    // Only a NUMBER question of a call's form, outside a repeating group,
    // holds a sum.
    body.sum_of =
      formData.question_type === 'number' &&
      !body.parent &&
      isCallFormChecklistType(checklist?.checklist_type)
        ? formData.sum_of || []
        : [];
    // A sum is worked out from its inputs, so it is never required.
    if (body.sum_of.length) {
      body.required = false;
    }
    // Required always or only under a condition, never both; a sum and a
    // layout element never.
    const requiredWhen =
      !displayOnly &&
      !body.required &&
      !body.sum_of.length &&
      Boolean(formData.required_when) &&
      Boolean(formData.required_when_question);
    body.required_when_question = requiredWhen
      ? formData.required_when_question
      : null;
    body.required_when_operator = requiredWhen
      ? formData.required_when_operator || ''
      : '';
    body.required_when_value =
      requiredWhen && formData.required_when_operator !== 'not_empty'
        ? (formData.required_when_value ?? null)
        : [];
    // A layout element takes no answer, and a question of a repeating group
    // is answered and exported in the group's rows: the server refuses an
    // alias or a profile value for them.
    const ownAnswer = !displayOnly && !body.parent;
    body.export_alias = ownAnswer ? (formData.export_alias || '').trim() : '';
    body.autofill_source =
      ownAnswer && AUTOFILL_QUESTION_TYPES.includes(formData.question_type)
        ? formData.autofill_source || ''
        : '';
    // One source at a time, and none for an answer that is worked out.
    body.prefill_from =
      ownAnswer &&
      !body.autofill_source &&
      !body.sum_of.length &&
      PREFILL_QUESTION_TYPES.includes(formData.question_type)
        ? formData.prefill_from || null
        : null;
    // The server refuses the setting where the applicant reads the answers
    // anyway, or where they are kept in a repeating group's.
    // Not knowing the form's type, the editor leaves the setting as stored.
    if (checklist?.checklist_type) {
      body.hidden_from_applicant =
        canHideFromApplicant({
          checklistType: checklist.checklist_type,
          questionType: formData.question_type,
          parent: body.parent,
        }) && Boolean(formData.hidden_from_applicant);
    }
    // Sections do not nest, and a repeating group's questions follow it.
    body.section =
      formData.question_type === 'section' || body.parent
        ? null
        : formData.section || null;

    if (formData.conditions?.length) {
      body.dependency_logic_operator = formData.dependency_logic_operator;
    }
    return { body, minSelections, deferMinSelections };
  };

  const onSubmit = async (formData: ChecklistQuestionForm) => {
    try {
      const { body, minSelections, deferMinSelections } = toBody(formData);

      // Conditions removed go before the question is saved: the server
      // refuses to move a question into or out of a repeating group while it
      // holds a condition the new place does not allow, and the question
      // saved without one may then be shown to the applicant while the
      // question it named is hidden from them.
      const prevConditions = initialValuesWithDeps?.conditions || [];
      const conditions = formData.conditions || [];
      const removedConditions = prevConditions.filter(
        (p) =>
          !deletedConditions.current.has(p.uuid) &&
          !conditions.some(
            (cond) => cond.depends_on_question === p.depends_on_question,
          ),
      );
      await Promise.all(
        removedConditions.map((cond) =>
          checklistsAdminQuestionDependenciesDestroy({
            path: { uuid: cond.uuid },
          }).then(() => deletedConditions.current.add(cond.uuid)),
        ),
      );

      // Save question
      let saved: QuestionAdmin = savedQuestion ? { ...savedQuestion } : null;
      if (isEdit) {
        // Only what was changed here: a field sent as it was when the editor
        // opened would undo a change made meanwhile, such as a move in the
        // form's outline. The server checks the result against the stored
        // question.
        saved = await checklistsAdminQuestionsPartialUpdate({
          path: { uuid: question.uuid },
          body: initialValuesWithDeps
            ? changedFields(body, {
                // What the form did not hold, as it would have sent it.
                ...toBody(initialValuesWithDeps).body,
                // What it held, as stored: what it cleans up, such as a rule
                // naming a column the group lost, counts as a change.
                ...withoutUndefined(initialValuesWithDeps),
              })
            : body,
        }).then((response) => response.data);
      } else if (!savedQuestion) {
        saved = await checklistsAdminQuestionsCreate({
          body,
        }).then((response) => response.data);
      }

      setSavedQuestion(saved);

      const isSelectType = ['single_select', 'multi_select'].includes(
        formData.question_type,
      );

      // Save options (for single-select and multi-select)
      if (isSelectType && formData.options) {
        const prevOptions =
          (savedQuestion
            ? savedQuestion.question_options
            : question?.question_options) || [];
        prevOptions.sort((a, b) => (a.order > b.order ? 1 : -1));
        const optionsCount = prevOptions.length;
        // Options with order
        const options = formData.options.map((opt, idx) => ({
          order: idx,
          label: opt,
        }));
        const newOptions = options.slice(optionsCount);
        const updatedOptions = options.filter((opt, index) =>
          prevOptions.some(
            (prev) => prev.order === index && prev.label !== opt.label,
          ),
        );
        const removedOptions = prevOptions.slice(options.length);

        const optionsPromises = [];
        // Create new options
        for (const opt of newOptions) {
          optionsPromises.push(
            checklistsAdminQuestionOptionsCreate({
              body: {
                question: saved.url,
                label: opt.label,
                order: opt.order,
              },
            }),
          );
        }
        // Update existing options
        for (const opt of updatedOptions) {
          optionsPromises.push(
            checklistsAdminQuestionOptionsPartialUpdate({
              path: {
                uuid: prevOptions.find((prev) => prev.order === opt.order).uuid,
              },
              body: opt,
            }),
          );
        }
        // Remove deleted options
        for (const opt of removedOptions) {
          optionsPromises.push(
            checklistsAdminQuestionOptionsDestroy({
              path: { uuid: opt.uuid },
            }),
          );
        }

        await Promise.all(optionsPromises);
      }

      if (deferMinSelections) {
        saved = await checklistsAdminQuestionsPartialUpdate({
          path: { uuid: saved.uuid },
          body: { min_selections: minSelections },
        }).then((response) => response.data);
      }

      // Save visibility options (dependencies)
      if (conditions.length || removedConditions.length) {
        const storedConditions = prevConditions.filter(
          (p) => !deletedConditions.current.has(p.uuid),
        );
        const newConditions = conditions.filter(
          (cond) =>
            !storedConditions.some(
              (p) => p.depends_on_question === cond.depends_on_question,
            ),
        );
        const updatedConditions = [];
        conditions.forEach((cond) => {
          const prevCond = storedConditions.find(
            (p) => p.depends_on_question === cond.depends_on_question,
          );
          if (
            prevCond &&
            (prevCond.operator !== cond.operator ||
              !isEqual(
                prevCond.required_answer_value,
                cond.required_answer_value,
              ))
          ) {
            updatedConditions.push({ ...cond, uuid: prevCond.uuid });
          }
        });
        const dependenciesPromises = [];
        // Create new conditions
        for (const cond of newConditions) {
          dependenciesPromises.push(
            checklistsAdminQuestionDependenciesCreate({
              body: { question: saved.url, ...toConditionBody(cond) },
            }),
          );
        }
        // Update existing condition
        for (const cond of updatedConditions) {
          dependenciesPromises.push(
            checklistsAdminQuestionDependenciesPartialUpdate({
              path: { uuid: cond.uuid },
              body: toConditionBody(cond),
            }),
          );
        }
        await Promise.all(dependenciesPromises);
        if (dependenciesPromises.length || removedConditions.length) {
          // Invalidate question dependencies query (after 1 sec to prevent immediate refetch)
          setTimeout(() => {
            queryClient.invalidateQueries({
              queryKey: ['QuestionDeps', question?.uuid],
            });
          }, 1000);
        }
      }

      // Save onboarding metadata (for onboarding checklists only)
      if (isOnboardingChecklist) {
        const hasCustomerField = Boolean(
          formData.maps_to_customer_field?.trim(),
        );
        const hasIntentField = Boolean(formData.intent_field?.trim());

        if (hasCustomerField || hasIntentField) {
          // Create or update metadata
          if (onboardingMetadata?.uuid) {
            // Update existing
            await onboardingQuestionMetadataUpdate({
              path: { uuid: onboardingMetadata.uuid },
              body: {
                question: saved.url,
                maps_to_customer_field:
                  formData.maps_to_customer_field?.trim() || '',
                intent_field: formData.intent_field?.trim() || '',
              },
            });
          } else {
            // Create new
            await onboardingQuestionMetadataCreate({
              // Create only; both columns default to blank on the server.
              body: {
                question: saved.url,
                // eslint-disable-next-line waldur-custom/no-undefined-in-mutation-body -- create-only, server default is ''
                maps_to_customer_field:
                  formData.maps_to_customer_field?.trim() || undefined,
                // eslint-disable-next-line waldur-custom/no-undefined-in-mutation-body -- create-only, server default is ''
                intent_field: formData.intent_field?.trim() || undefined,
              },
            });
          }

          // Invalidate metadata query
          setTimeout(() => {
            queryClient.invalidateQueries({
              queryKey: ['OnboardingMetadata', saved.uuid],
            });
          }, 1000);
        } else if (
          shouldRemoveOnboardingMetadata(formData, onboardingMetadata?.uuid)
        ) {
          await onboardingQuestionMetadataDestroy({
            path: { uuid: onboardingMetadata.uuid },
          });
          // Drop the deleted row from the cache at once: reopening the
          // question before a delayed refetch would edit a row that is gone.
          queryClient.setQueryData(['OnboardingMetadata', saved.uuid], null);
        }
      }

      if (!isEdit) {
        // Invalidate the checklists table query cache
        queryClient.invalidateQueries({
          queryKey: ['table', CHECKLIST_TABLE_ID],
        });
      }

      // Invalidate checklist questions query (after 1 sec to prevent immediate refetch)
      setTimeout(() => {
        queryClient.invalidateQueries({
          queryKey: ['ChecklistQuestions', checklist.uuid],
        });
      }, 1000);

      // Refetch the questions table
      queryClient.invalidateQueries({
        queryKey: ['table', 'ChecklistQuestions-' + checklist.uuid],
      });

      onSaved?.(saved);
      const messages = questionMessages(formData.question_type);
      showSuccess(isEdit ? messages.updated : messages.added);
      // Only a retry after a partial failure reuses it; "Create another"
      // must create a new question.
      setSavedQuestion(null);
      deletedConditions.current.clear();
      return true;
    } catch (e) {
      showErrorResponse(
        e,
        isEdit
          ? translate('Unable to update question.')
          : translate('Unable to add question.'),
      );
      return false;
    }
  };

  if (isLoadingDeps || isLoadingMetadata) {
    return <EditorLoading />;
  } else if (errorDeps) {
    return <LoadingErred loadData={refetchDeps} />;
  } else if (errorMetadata) {
    return <LoadingErred loadData={refetchMetadata} />;
  }

  const messages = questionMessages(
    question?.question_type ?? initialValues?.question_type,
  );
  const heading = isEdit ? messages.edit : messages.add;
  return (
    <AnsweredLockContext.Provider value={answeredLock}>
      <EarlierFormsContext.Provider value={earlierForms}>
        <QuestionForm
          title={title ?? heading}
          initialValues={initialValuesWithDeps}
          isEdit={isEdit}
          onSubmit={onSubmit}
          onDone={onDone}
          checklist={checklist}
          question={question || savedQuestion}
          layout={layout}
          onCancel={onCancel}
          onDirtyChange={onDirtyChange}
          onValuesChange={onValuesChange}
          panelActions={panelActions}
        />
      </EarlierFormsContext.Provider>
    </AnsweredLockContext.Provider>
  );
};

export const QuestionFormDialog: FC<QuestionFormDialogProps> = ({
  resolve: { checklist, question },
  initialValues,
}) => {
  const { closeDialog } = useModal();
  return (
    <QuestionEditor
      checklist={checklist}
      question={question}
      initialValues={initialValues}
      onDone={closeDialog}
    />
  );
};
