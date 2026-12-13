import { CursorClickIcon, PlusIcon } from '@phosphor-icons/react';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { QuestionTypeEnum } from 'waldur-js-client';
import { QueryState } from 'waldur-layout';
import { AnsweredLock } from 'waldur-projects/question-editor';
import { AlertItem, Menu, NoResult } from 'waldur-ui';

import { FormQuestion, nextOrder } from '../outline';
import {
  EditableForm as Form,
  useConditionalQuestions,
  useFormAccess,
  useFormQuestions,
  useIsStaff,
} from '../queries';
import {
  confirmDiscard,
  hasUnsavedChanges,
  setUnsavedChanges,
} from '../unsavedChanges';
import { useFitToWindow } from '../useFitToWindow';

import { FormOutline } from './FormOutline';
import { Selection, SettingsPanel } from './SettingsPanel';

const ADD_OPTIONS: Array<{ type: QuestionTypeEnum; label: () => string }> = [
  { type: 'text_input', label: () => translate('Question') },
  { type: 'title', label: () => translate('Title') },
  { type: 'instructions', label: () => translate('Instructions') },
  { type: 'section', label: () => translate('Section') },
];

/** The section a question added now goes into: the selected one's. */
const sectionOf = (selection: Selection | null) => {
  if (selection?.kind !== 'edit') {
    return selection?.kind === 'new' ? selection.section : null;
  }
  const { question } = selection;
  return question.question_type === 'section'
    ? question.uuid
    : (question.section ?? null);
};

/**
 * What a form people have answered keeps of the selected question, for an
 * editor who is not staff (waldur-mastermind#1586): an answered question its
 * answer type, limits and options; an answered or required one, or a section
 * holding one, its conditions; and no question becomes required.
 */
const answeredLockOf = (
  selection: Selection,
  questions: FormQuestion[],
): AnsweredLock => {
  if (selection.kind === 'new') {
    return { answers: false, conditions: false, required: true };
  }
  const { question } = selection;
  const keepsConditions = (item: FormQuestion) =>
    item.has_answers || item.required;
  return {
    answers: question.has_answers,
    conditions:
      keepsConditions(question) ||
      (question.question_type === 'section' &&
        questions.some(
          (item) => item.section === question.uuid && keepsConditions(item),
        )),
    required: true,
  };
};

interface EditableFormProps {
  callUuid: string;
  form: Form;
  builtIns: boolean;
  notice?: ReactNode;
  actions?: ReactNode;
}

const EditableForm = ({
  callUuid,
  form,
  builtIns,
  notice,
  actions,
}: EditableFormProps) => {
  const questions = useFormQuestions(form.uuid, true);
  const urls = useMemo(
    () => questions.data?.map((question) => question.url),
    [questions.data],
  );
  const conditional = useConditionalQuestions(form.uuid, urls);
  const [selection, setSelection] = useState<Selection | null>(null);
  const adds = useRef(0);
  const aside = useFitToWindow();
  const staff = useIsStaff();
  const answeredCount = form.answered_completions_count ?? 0;
  // Staff are not limited on a form people have answered.
  const limited = !staff && answeredCount > 0;

  // Nothing is left unsaved once the editor closes, whichever way.
  useEffect(() => () => setUnsavedChanges(false), []);

  useEffect(() => {
    if (!selection) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => {
      if (hasUnsavedChanges()) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [selection]);

  /** Leaves the open question, asking first when it has unsaved changes. */
  const select = async (next: Selection | null) => {
    // The open question again: nothing to leave, nothing to discard.
    if (
      next?.kind === 'edit' &&
      selection?.kind === 'edit' &&
      next.question.uuid === selection.question.uuid
    ) {
      return;
    }
    if (!(await confirmDiscard())) {
      return;
    }
    setSelection(next);
  };

  const add = (type: QuestionTypeEnum) =>
    select({
      kind: 'new',
      id: ++adds.current,
      type,
      order: nextOrder(questions.data ?? []),
      // A section does not go into another one.
      section: type === 'section' ? null : sectionOf(selection),
    });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p>
          <span className="text-tertiary">{translate('Form')}: </span>
          <span className="font-semibold">{form.name}</span>
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {actions}
          <Menu>
            <Menu.TriggerButton variant="primary" size="lg">
              <span className="inline-flex items-center gap-2">
                <PlusIcon weight="bold" aria-hidden="true" />
                {translate('Add')}
              </span>
            </Menu.TriggerButton>
            <Menu.Content look="actions" side="bottom" align="end">
              {ADD_OPTIONS.map((option) => (
                <Menu.Item key={option.type} onSelect={() => add(option.type)}>
                  {option.label()}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu>
        </div>
      </div>
      {limited && (
        <AlertItem
          type="floating"
          variant="info"
          className="mb-4"
          title={
            answeredCount === 1
              ? translate('1 submission has answers to this form')
              : translate('{count} submissions have answers to this form', {
                  count: answeredCount,
                })
          }
          body={translate(
            'You can still change wording and help, rename and add options, and add optional questions. Answered questions keep their answer type, limits and conditions and cannot be deleted, and no question can become required.',
          )}
        />
      )}
      {notice}
      <QueryState
        query={questions}
        errorTitle={translate('Could not load the form')}
      >
        {() => (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(312px,416px)]">
            <FormOutline
              callUuid={callUuid}
              builtIns={builtIns}
              questions={questions.data as FormQuestion[]}
              conditional={conditional.data ?? new Set()}
              selectedUuid={
                selection?.kind === 'edit' ? selection.question.uuid : undefined
              }
              onSelect={(question) =>
                select({
                  kind: 'edit',
                  question: questions.data.find(
                    (item) => item.uuid === question.uuid,
                  ),
                })
              }
            />
            <aside
              ref={aside}
              aria-label={translate('Settings')}
              className="rounded-xl border border-secondary bg-primary lg:sticky lg:top-4"
            >
              {selection ? (
                <SettingsPanel
                  // A panel of its own for each question and each add: no
                  // edits or saved state carry over from the last one.
                  key={
                    selection.kind === 'edit'
                      ? selection.question.uuid
                      : `new-${selection.id}`
                  }
                  form={form}
                  selection={selection}
                  answeredLock={
                    limited
                      ? answeredLockOf(selection, questions.data)
                      : undefined
                  }
                  onClose={() => {
                    setUnsavedChanges(false);
                    setSelection(null);
                  }}
                  onCreated={(question) => {
                    setUnsavedChanges(false);
                    setSelection({ kind: 'edit', question });
                  }}
                  onCancel={() => select(null)}
                  onDirtyChange={(value) => {
                    setUnsavedChanges(value);
                  }}
                />
              ) : (
                <NoResult
                  icon={<CursorClickIcon weight="bold" size={24} />}
                  title={translate('Nothing selected')}
                  message={translate(
                    'Choose a part of the form to change it, or add a new one.',
                  )}
                  noAction
                />
              )}
            </aside>
          </div>
        )}
      </QueryState>
    </>
  );
};

interface FormEditorProps {
  callUuid: string;
  formUuid: string;
  /** The application's built-in parts around the form, as applicants see them. */
  builtIns?: boolean;
  /** Shown in place of the editor when the user may not change the form. */
  readOnly: ReactNode;
  /** Shown above the outline, such as which other steps use the form. */
  notice?: ReactNode;
  /** Shown next to Add, such as replacing the form. */
  actions?: ReactNode;
}

/**
 * A call's form, with its outline and settings panel, when the user may edit
 * it; `readOnly` otherwise. Staff may edit any form, shared ones too.
 */
export const FormEditor = ({
  callUuid,
  formUuid,
  builtIns = false,
  readOnly,
  notice,
  actions,
}: FormEditorProps) => {
  const access = useFormAccess(formUuid);
  return (
    <QueryState
      query={access}
      errorTitle={translate('Could not load the form')}
    >
      {() =>
        access.data.access === 'edit' ? (
          <EditableForm
            callUuid={callUuid}
            form={access.data.form}
            builtIns={builtIns}
            notice={notice}
            actions={actions}
          />
        ) : (
          readOnly
        )
      }
    </QueryState>
  );
};
