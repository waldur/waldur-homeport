import { CursorClickIcon, PlusIcon } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  checklistsAdminQuestionsPartialUpdate,
  checklistsAdminReorder,
  QuestionAdmin,
  QuestionTypeEnum,
} from 'waldur-js-client';
import { QueryState } from 'waldur-layout';
import { useNotify } from 'waldur-notifications';
import { ChecklistQuestionForm } from 'waldur-projects';
import { AnsweredLock, EarlierForm } from 'waldur-projects/question-editor';
import { AlertItem, Menu, NoResult, SegmentedControl, cn } from 'waldur-ui';

import {
  applyPlacements,
  buildOutline,
  FormQuestion,
  Placement,
  placeAt,
  positionOf,
} from '../outline';
import { buildPreviewQuestions, DRAFT_UUID } from '../preview';
import {
  EditableForm as Form,
  formQuestionsKey,
  questionsChanged,
  useFormAccess,
  useFormConditions,
  useFormQuestions,
  useIsStaff,
} from '../queries';
import {
  confirmDiscard,
  hasUnsavedChanges,
  setUnsavedChanges,
} from '../unsavedChanges';

import { FormOutline } from './FormOutline';
import { PreviewPanel } from './PreviewPanel';
import { Selection, SettingsPanel } from './SettingsPanel';
import { formLoading, WholePreview, wholePreviewLabel } from './WholePreview';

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

/** Tells one selection's panel from the next (see SettingsPanel's key). */
const selectionKey = (selection: Selection) =>
  selection.kind === 'edit' ? selection.question.uuid : `new-${selection.id}`;

/**
 * What a form people have answered keeps of the selected question, for an
 * editor who is not staff (waldur-mastermind#1586): an answered question its
 * answer type, limits and options; an answered or required one, or a section
 * holding one, its conditions; and no question becomes required. Answers
 * given while hidden from the applicant stay hidden (waldur-mastermind#1513):
 * an answered hidden question, or a hidden section holding an answered
 * question not hidden itself, keeps the setting.
 */
const answeredLockOf = (
  selection: Selection,
  questions: FormQuestion[],
): AnsweredLock => {
  if (selection.kind === 'new') {
    return { answers: false, conditions: false, required: true };
  }
  const { question } = selection;
  // Required always or under a condition: showing it would leave forms
  // answered without it incomplete.
  const keepsConditions = (item: FormQuestion) =>
    item.has_answers || item.required || Boolean(item.required_when_question);
  return {
    answers: question.has_answers,
    conditions:
      keepsConditions(question) ||
      (question.question_type === 'section' &&
        questions.some(
          (item) => item.section === question.uuid && keepsConditions(item),
        )),
    required: true,
    hidden:
      Boolean(question.hidden_from_applicant) &&
      (question.has_answers ||
        (question.question_type === 'section' &&
          questions.some(
            (item) =>
              item.section === question.uuid &&
              item.has_answers &&
              !item.hidden_from_applicant,
          ))),
  };
};

interface EditableFormProps {
  callUuid?: string;
  form: Form;
  builtIns: boolean;
  notice?: ReactNode;
  actions?: ReactNode;
  questionUuid?: string;
  earlierForms?: EarlierForm[];
}

const EditableForm = ({
  callUuid,
  form,
  builtIns,
  notice,
  actions,
  questionUuid,
  earlierForms,
}: EditableFormProps) => {
  const questions = useFormQuestions(form.uuid, true);
  const urls = useMemo(
    () => questions.data?.map((question) => question.url),
    [questions.data],
  );
  const conditions = useFormConditions(form.uuid, urls);
  const conditional = useMemo(
    () => new Set(conditions.data?.map((condition) => condition.question)),
    [conditions.data],
  );
  const [selection, setSelection] = useState<Selection | null>(null);
  // The open question's settings as edited, by its panel's key.
  const [draft, setDraft] = useState<{
    key: string;
    values: ChecklistQuestionForm;
  } | null>(null);
  // The settings and the preview take turns beside the outline; choosing
  // another part keeps the one shown.
  const [view, setView] = useState<'settings' | 'preview'>('settings');
  const [wholePreview, setWholePreview] = useState(false);
  const adds = useRef(0);
  const staff = useIsStaff();
  const answeredCount = form.answered_completions_count ?? 0;
  // Staff are not limited on a form people have answered.
  const limited = !staff && answeredCount > 0;

  // Nothing is left unsaved once the editor closes, whichever way.
  useEffect(() => () => setUnsavedChanges(false), []);

  // A form opens on its first part, or on the question the link names, once:
  // closing the panel, or the questions reloading on a return to the tab,
  // leaves the selection alone.
  const opened = useRef<string | null>(null);
  const reloadedFor = useRef<string | null>(null);
  const { refetch: reloadQuestions, isFetching: questionsLoading } = questions;
  useEffect(() => {
    const target = `${form.uuid}/${questionUuid ?? ''}`;
    if (!questions.data || opened.current === target) {
      return;
    }
    const formOpened = opened.current?.startsWith(`${form.uuid}/`);
    const named = questionUuid
      ? questions.data.find((question) => question.uuid === questionUuid)
      : undefined;
    // Questions read before the linked one was added: read them again,
    // once, before opening the form on its first part.
    if (questionUuid && !named) {
      if (questionsLoading) {
        return;
      }
      if (reloadedFor.current !== target) {
        reloadedFor.current = target;
        void reloadQuestions();
        return;
      }
    }
    opened.current = target;
    if (named) {
      // Leaving the page that linked here already asked about unsaved
      // changes.
      setSelection({ kind: 'edit', question: named });
      setDraft(null);
      setView('settings');
      return;
    }
    if (formOpened) {
      return;
    }
    const [top] = buildOutline(questions.data);
    // A part the user chose meanwhile, such as one being added, stays.
    setSelection(
      (current) =>
        current ?? (top ? { kind: 'edit', question: top.question } : null),
    );
  }, [
    form.uuid,
    questionUuid,
    questions.data,
    questionsLoading,
    reloadQuestions,
  ]);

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

  /** Opens another part, or none. Edits made to the last one are gone. */
  const open = (next: Selection | null) => {
    setSelection(next);
    setDraft(null);
  };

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
    open(next);
  };

  const loading = formLoading(questions, conditions);
  const key = selection ? selectionKey(selection) : undefined;
  const previewQuestions = useMemo(
    () =>
      buildPreviewQuestions(
        questions.data ?? [],
        conditions.data ?? [],
        selection && draft?.key === key
          ? {
              question:
                selection.kind === 'edit' ? selection.question : undefined,
              values: draft.values,
              position: Number.isFinite(Number(draft.values.order))
                ? Number(draft.values.order)
                : undefined,
            }
          : undefined,
      ),
    [questions.data, conditions.data, selection, draft, key],
  );

  const queryClient = useQueryClient();
  const { showErrorResponse } = useNotify();
  // Bumped to open the selected question afresh after a move.
  const [reopened, setReopened] = useState(0);

  /**
   * Saves `placements` as the form's layout: shown at once, and put back if
   * the server refuses it (`onRefused` runs then). The questions as stored,
   * or null.
   */
  const saveLayout = async (
    placements: Placement[],
    onRefused?: () => void,
  ): Promise<QuestionAdmin[] | null> => {
    const key = formQuestionsKey(form.uuid);
    // A reload under way would bring back the order from before the move.
    await queryClient.cancelQueries({ queryKey: key });
    const before = queryClient.getQueryData<QuestionAdmin[]>(key);
    queryClient.setQueryData<QuestionAdmin[]>(key, (data) =>
      data ? applyPlacements(data, placements) : data,
    );
    let stored: QuestionAdmin[];
    try {
      stored = (
        await checklistsAdminReorder({
          path: { uuid: form.uuid },
          body: { questions: placements },
        })
      ).data;
    } catch (error) {
      queryClient.setQueryData(key, before);
      onRefused?.();
      showErrorResponse(error, translate('Unable to move the question.'));
      return null;
    }
    await queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData(key, stored);
    // A question moved into a section, or out of one, changes the findings.
    void questionsChanged(queryClient);
    return stored;
  };

  /**
   * Puts a question just saved at `position` among its rows, as its
   * editor's Question order asks; the others move to make room and the
   * whole form is numbered anew. A repeating group's columns are numbered
   * one by one, as the layout leaves them out.
   */
  const place = async (saved: QuestionAdmin, position: number) => {
    const key = formQuestionsKey(form.uuid);
    // The reload the save started would not have the question's new place.
    await queryClient.cancelQueries({ queryKey: key });
    const placing = placeAt(
      queryClient.getQueryData<QuestionAdmin[]>(key) ?? [],
      saved,
      position,
    );
    if (placing.kind === 'layout') {
      await saveLayout(placing.placements);
      return;
    }
    try {
      for (const { uuid, order } of placing.orders) {
        await checklistsAdminQuestionsPartialUpdate({
          path: { uuid },
          body: { order },
        });
      }
    } catch (error) {
      showErrorResponse(error, translate('Unable to move the question.'));
    }
    await queryClient.invalidateQueries({ queryKey: key });
  };

  /**
   * Saves a move of the outline. The open question's editor sends only what
   * was changed in it, so a move stays; but if the move took that question
   * to another section, the editor's Section field is out of date, so the
   * question is opened afresh, once its unsaved changes, if any, may go.
   */
  const reorder = async (placements: Placement[]): Promise<boolean> => {
    const open = selection?.kind === 'edit' ? selection.question : undefined;
    const reopen =
      open &&
      placements.some(
        (placement) =>
          placement.uuid === open.uuid &&
          placement.section !== (open.section ?? null),
      );
    const unsaved = hasUnsavedChanges();
    if (reopen && !(await confirmDiscard())) {
      return false;
    }
    const stored = await saveLayout(placements, () =>
      // The open question stays as it was, its changes still unsaved.
      setUnsavedChanges(unsaved),
    );
    if (!stored) {
      return false;
    }
    const fresh = reopen && stored.find((item) => item.uuid === open.uuid);
    if (fresh) {
      setSelection({ kind: 'edit', question: fresh });
      setDraft(null);
      setReopened((value) => value + 1);
    }
    return true;
  };

  const add = async (type: QuestionTypeEnum) => {
    // A section does not go into another one.
    const section = type === 'section' ? null : sectionOf(selection);
    await select({
      kind: 'new',
      id: ++adds.current,
      type,
      // After the rows it joins.
      order: positionOf(questions.data ?? [], {
        uuid: DRAFT_UUID,
        question_type: type,
        section,
        parent: null,
      }),
      section,
    });
    // A new part starts in its settings.
    setView('settings');
  };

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
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(312px,416px)]">
            <FormOutline
              callUuid={callUuid}
              builtIns={builtIns}
              questions={questions.data as FormQuestion[]}
              conditional={conditional}
              selectedUuid={
                selection?.kind === 'edit' ? selection.question.uuid : undefined
              }
              onReorder={reorder}
              onSelect={(question) =>
                select({
                  kind: 'edit',
                  question: questions.data.find(
                    (item) => item.uuid === question.uuid,
                  ),
                })
              }
            />
            {/* As tall as its content, up to the visible area: longer
              settings scroll inside the panel, above its buttons. */}
            <div className="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--layout-sticky-top)+16px)] lg:max-h-[calc(var(--layout-sticky-height)-32px)]">
              <SegmentedControl<'settings' | 'preview'>
                aria-label={translate('Show')}
                fullWidth
                options={[
                  { value: 'settings', label: translate('Settings') },
                  { value: 'preview', label: translate('Preview') },
                ]}
                value={view}
                onValueChange={setView}
              />
              <aside
                aria-label={translate('Settings')}
                className={cn(
                  'flex min-h-0 flex-col rounded-xl border border-secondary bg-primary',
                  view !== 'settings' && 'hidden',
                )}
              >
                {selection ? (
                  <SettingsPanel
                    // A panel of its own for each question and each add: no
                    // edits or saved state carry over from the last one.
                    key={
                      selection.kind === 'edit'
                        ? `${selection.question.uuid}-${reopened}`
                        : `new-${selection.id}`
                    }
                    form={form}
                    selection={selection}
                    position={
                      selection.kind === 'edit'
                        ? positionOf(
                            questions.data ?? [],
                            questions.data?.find(
                              (item) => item.uuid === selection.question.uuid,
                            ) ?? selection.question,
                          )
                        : selection.order
                    }
                    onPlace={place}
                    earlierForms={earlierForms}
                    answeredLock={
                      limited
                        ? answeredLockOf(selection, questions.data)
                        : undefined
                    }
                    onClose={() => {
                      setUnsavedChanges(false);
                      open(null);
                    }}
                    onCreated={(question) => {
                      setUnsavedChanges(false);
                      open({ kind: 'edit', question });
                    }}
                    onCancel={() => select(null)}
                    onDirtyChange={(value) => {
                      setUnsavedChanges(value);
                    }}
                    onValuesChange={(values) =>
                      setDraft({ key: selectionKey(selection), values })
                    }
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
              <aside
                aria-label={translate('Preview')}
                className={cn(
                  'flex min-h-0 flex-col rounded-xl border border-secondary bg-primary',
                  view !== 'preview' && 'hidden',
                )}
              >
                <PreviewPanel
                  wholeLabel={wholePreviewLabel(builtIns)}
                  onPreviewWhole={() => setWholePreview(true)}
                  questions={previewQuestions}
                  loading={loading}
                  selectedUuid={
                    selection?.kind === 'edit'
                      ? selection.question.uuid
                      : selection
                        ? DRAFT_UUID
                        : undefined
                  }
                />
              </aside>
            </div>
          </div>
        )}
      </QueryState>
      {wholePreview && (
        <WholePreview
          callUuid={callUuid}
          formName={form.name}
          application={builtIns}
          questions={previewQuestions}
          loading={loading}
          onClose={() => setWholePreview(false)}
        />
      )}
    </>
  );
};

interface FormEditorProps {
  /** The call whose form it is; none for a template. */
  callUuid?: string;
  formUuid: string;
  /** The application's built-in parts around the form, as applicants see them. */
  builtIns?: boolean;
  /** Shown in place of the editor when the user may not change the form. */
  readOnly: ReactNode;
  /** False where nobody changes the form here, as on an archived call. */
  editable?: boolean;
  /** Shown above the outline, such as which other steps use the form. */
  notice?: ReactNode;
  /** Shown next to Add, such as replacing the form. */
  actions?: ReactNode;
  /** The question to open the form on; its first part otherwise. */
  questionUuid?: string;
  /** The call's forms filled in before this one, which its questions may
   * read. */
  earlierForms?: EarlierForm[];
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
  editable = true,
  notice,
  actions,
  questionUuid,
  earlierForms,
}: FormEditorProps) => {
  const access = useFormAccess(formUuid);
  return (
    <QueryState
      query={access}
      errorTitle={translate('Could not load the form')}
    >
      {() =>
        editable && access.data.access === 'edit' ? (
          <EditableForm
            callUuid={callUuid}
            form={access.data.form}
            builtIns={builtIns}
            notice={notice}
            actions={actions}
            questionUuid={questionUuid}
            earlierForms={earlierForms}
          />
        ) : (
          readOnly
        )
      }
    </QueryState>
  );
};
