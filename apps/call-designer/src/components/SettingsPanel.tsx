import { TrashIcon } from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  checklistsAdminQuestionsDestroy,
  checklistsAdminQuestionsRetrieve,
  QuestionAdmin,
  QuestionTypeEnum,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import {
  ChecklistQuestionForm,
  questionInitialValues,
  questionMessages,
} from 'waldur-projects';
import {
  AnsweredLock,
  EarlierForm,
  QuestionEditor,
} from 'waldur-projects/question-editor';
import { BaseButton, useModal } from 'waldur-ui';

import {
  EditableForm,
  formConditionsKey,
  formQuestionsKey,
  questionsChanged,
} from '../queries';

/** What the panel shows: a question of the form, or one being added. */
export type Selection =
  | { kind: 'edit'; question: QuestionAdmin }
  | {
      kind: 'new';
      /** Tells one add from the next, so each gets an editor of its own. */
      id: number;
      type: QuestionTypeEnum;
      /** Its place among the rows it joins, from 1: after them. */
      order: number;
      section?: string | null;
    };

interface SettingsPanelProps {
  form: EditableForm;
  selection: Selection;
  /** Where the question is shown among its rows, from 1: what its Question
   * order shows. It follows moves made in the outline meanwhile. */
  position: number;
  /** After a save that asks for another place among its rows. */
  onPlace(saved: QuestionAdmin, position: number): Promise<void>;
  /** What a form people have answered keeps of the selected question. */
  answeredLock?: AnsweredLock;
  /** The forms filled in before this one, whose answers it may read. */
  earlierForms?: EarlierForm[];
  /** After a save of an existing question, or a delete. */
  onClose(): void;
  /** After a new question is saved: it opens, where the outline shows it. */
  onCreated(question: QuestionAdmin): void;
  /** Cancel or Escape: the page asks first when there are unsaved changes. */
  onCancel(): void;
  onDirtyChange(dirty: boolean): void;
  /** The question's settings as they are edited, for the preview. */
  onValuesChange?(values: ChecklistQuestionForm): void;
}

const DeleteButton = ({
  form,
  question,
  onDeleted,
  answered,
}: {
  form: SettingsPanelProps['form'];
  question: QuestionAdmin;
  onDeleted(): void;
  // People have answered it: the server refuses to delete it.
  answered?: boolean;
}) => {
  const { confirm } = useModal();
  const { showSuccess, showErrorResponse } = useNotify();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () =>
      checklistsAdminQuestionsDestroy({ path: { uuid: question.uuid } }),
    onSuccess: async () => {
      showSuccess(questionMessages(question.question_type).deleted);
      onDeleted();
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: formQuestionsKey(form.uuid),
        }),
        queryClient.invalidateQueries({
          queryKey: formConditionsKey(form.uuid),
        }),
        questionsChanged(queryClient),
      ]);
    },
    // The server says why, such as a form people have answered.
    onError: (error) =>
      showErrorResponse(error, translate('Unable to delete the question.')),
  });
  return (
    <BaseButton
      variant="text-danger"
      size="lg"
      // In line with the fields, and narrow enough for the panel's buttons
      // to stay on one line while Save changes shows its spinner.
      className="-ms-2 px-2"
      label={translate('Delete')}
      iconNode={<TrashIcon weight="bold" />}
      pending={remove.isPending}
      disabled={answered}
      disabledReason={translate(
        'People have answered this question, so it cannot be deleted.',
      )}
      onClick={async () => {
        try {
          await confirm(
            questionMessages(question.question_type).confirmDelete,
            {
              section: () =>
                translate(
                  'The questions of the section stay in the form, outside any section.',
                ),
              repeating_group: () =>
                translate('Its columns are deleted with it.'),
            }[question.question_type]?.() ??
              translate('Applicants will no longer see it.'),
            { forDeletion: true },
          );
        } catch {
          return;
        }
        remove.mutate();
      }}
    />
  );
};

/**
 * The shared question editor (waldur-projects/question-editor) beside the
 * outline, for the selected question or the one being added.
 */
export const SettingsPanel = ({
  form,
  selection,
  position,
  onPlace,
  onClose,
  onCreated,
  onCancel,
  onDirtyChange,
  onValuesChange,
  answeredLock,
  earlierForms,
}: SettingsPanelProps) => {
  const created = useRef<QuestionAdmin>(null);
  const updated = useRef<QuestionAdmin>(null);
  // The settings as last edited: the place asked for when they are saved.
  const latest = useRef<ChecklistQuestionForm>(null);
  const queryClient = useQueryClient();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Keyboard users land in the panel they opened.
    panel.current?.querySelector<HTMLElement>('h2')?.focus();
  }, []);

  const question = selection.kind === 'edit' ? selection.question : undefined;
  // Once per selection: new values on a refetch would reset the form and
  // drop what the user has typed.
  const stored = useMemo(
    () =>
      selection.kind === 'edit'
        ? questionInitialValues(selection.question)
        : {
            question_type: selection.type,
            description: '',
            required: false,
            section: selection.section ?? null,
            dependency_logic_operator: 'and' as const,
          },
    [selection],
  );
  // Question order is the place the question is shown at, not the number it
  // is sorted by: a move in the outline updates it, unless it was edited.
  const initialValues = useMemo(
    () => ({ ...stored, order: position }),
    [stored, position],
  );
  const messages = questionMessages(
    selection.kind === 'edit'
      ? selection.question.question_type
      : selection.type,
  );
  const title = selection.kind === 'edit' ? messages.edit : messages.add;

  return (
    <div
      ref={panel}
      // Full height while the question loads: a panel shrunk to the spinner
      // would shorten the page and lose its scroll position.
      className="flex min-h-0 flex-col lg:has-[>[data-slot=editor-loading]]:h-(--layout-sticky-height) [&_h2]:outline-none"
      data-testid="settings-panel"
    >
      <QuestionEditor
        checklist={form}
        question={question}
        initialValues={initialValues}
        layout="panel"
        title={title}
        answeredLock={answeredLock}
        earlierForms={earlierForms}
        onDone={async () => {
          // Saved with another place asked for, or added: it goes there, and
          // the rest of the form moves to make room.
          const done = created.current ?? updated.current;
          const wanted = Number(latest.current?.order ?? initialValues.order);
          if (
            done &&
            Number.isFinite(wanted) &&
            (!question || wanted !== initialValues.order)
          ) {
            await onPlace(done, wanted);
          }
          if (!created.current) {
            onClose();
            return;
          }
          // The create response predates the question's options and
          // conditions: open the question as it is stored now.
          const saved = created.current;
          created.current = null;
          let stored: QuestionAdmin | undefined;
          try {
            stored = (
              await checklistsAdminQuestionsRetrieve({
                path: { uuid: saved.uuid },
              })
            ).data;
          } catch {
            // Opening it as created beats not opening it at all.
          }
          onCreated(stored ?? saved);
        }}
        onCancel={onCancel}
        onDirtyChange={onDirtyChange}
        onValuesChange={(values) => {
          latest.current = values;
          onValuesChange?.(values);
        }}
        onSaved={(saved) => {
          if (question) {
            updated.current = saved;
          } else {
            created.current = saved;
          }
          return Promise.all([
            queryClient.invalidateQueries({
              queryKey: formQuestionsKey(form.uuid),
            }),
            queryClient.invalidateQueries({
              queryKey: formConditionsKey(form.uuid),
            }),
            questionsChanged(queryClient),
          ]);
        }}
        panelActions={
          question ? (
            <DeleteButton
              form={form}
              question={question}
              onDeleted={onClose}
              answered={
                answeredLock
                  ? answeredLock.answers
                  : // Staff too: the server refuses to delete a question
                    // with answers of its own. A repeating group's
                    // questions have none, theirs are kept in the group's.
                    question.has_answers && !question.parent
              }
            />
          ) : null
        }
      />
    </div>
  );
};
