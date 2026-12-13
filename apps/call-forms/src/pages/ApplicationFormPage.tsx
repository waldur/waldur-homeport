import {
  ClipboardTextIcon,
  CursorClickIcon,
  LockIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { QuestionTypeEnum } from 'waldur-js-client';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import { AnsweredLock } from 'waldur-projects/question-editor';
import {
  AlertItem,
  AppLink,
  BaseButton,
  buttonVariants,
  LoadingSpinner,
  Menu,
  NoResult,
  useModal,
} from 'waldur-ui';

import { FormOutline } from '../components/FormOutline';
import { Selection, SettingsPanel } from '../components/SettingsPanel';
import { callFormPickerUrl } from '../links';
import { FormQuestion, nextOrder } from '../outline';
import {
  EditableCall,
  EditableForm as Form,
  useConditionalQuestions,
  useFormAccess,
  useFormQuestions,
  useHasProposals,
  useIsStaff,
} from '../queries';
import { useFitToWindow } from '../useFitToWindow';

const NoForm = ({ call }: { call: EditableCall }) => {
  const proposals = useHasProposals(call.uuid);
  if (proposals.isLoading) {
    return <LoadingSpinner />;
  }
  const state = {
    icon: <ClipboardTextIcon weight="bold" size={24} />,
    title: translate('This call has no form'),
  };
  if (proposals.isLoadingError) {
    return (
      <NoResult
        {...state}
        message={translate(
          'Applicants fill in only the built-in parts, such as the project details. Whether a form can still be chosen could not be checked.',
        )}
        actions={
          <BaseButton
            variant="tertiary"
            size="lg"
            label={translate('Try again')}
            onClick={() => proposals.refetch()}
          />
        }
      />
    );
  }
  if (proposals.data) {
    return (
      <NoResult
        {...state}
        message={translate(
          'Applicants fill in only the built-in parts, such as the project details. A form can no longer be chosen, because the call already has proposals.',
        )}
        noAction
      />
    );
  }
  return (
    <NoResult
      {...state}
      message={translate(
        'Applicants fill in only the built-in parts, such as the project details. You can choose a form in the general configuration of the call.',
      )}
      actions={
        <AppLink
          to={callFormPickerUrl(call.uuid)}
          className={buttonVariants({ variant: 'tertiary', size: 'lg' })}
        >
          {translate('Open call configuration')}
        </AppLink>
      }
    />
  );
};

/** A form the user cannot change here, such as one other calls use too. */
const SharedForm = ({ call }: { call: EditableCall }) => (
  <NoResult
    icon={<LockIcon weight="bold" size={24} />}
    title={translate('This form is shared')}
    message={translate(
      '{form} is also used by other calls or by the whole portal, so a change to it would change their application forms too. Only staff can change it.',
      { form: call.compliance_checklist_name },
    )}
    actions={
      <AppLink
        to={callFormPickerUrl(call.uuid)}
        className={buttonVariants({ variant: 'tertiary', size: 'lg' })}
      >
        {translate('Open call configuration')}
      </AppLink>
    }
  />
);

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

const EditableForm = ({ call, form }: { call: EditableCall; form: Form }) => {
  const questions = useFormQuestions(form.uuid, true);
  const urls = useMemo(
    () => questions.data?.map((question) => question.url),
    [questions.data],
  );
  const conditional = useConditionalQuestions(form.uuid, urls);
  const [selection, setSelection] = useState<Selection | null>(null);
  const dirty = useRef(false);
  const adds = useRef(0);
  const { confirm } = useModal();
  const aside = useFitToWindow();
  const staff = useIsStaff();
  const answeredCount = form.answered_completions_count ?? 0;
  // Staff are not limited on a form people have answered.
  const limited = !staff && answeredCount > 0;

  useEffect(() => {
    if (!selection) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current) {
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
    if (dirty.current) {
      try {
        await confirm(
          translate('Discard your changes?'),
          translate('The question has changes that are not saved.'),
          {
            positiveButton: translate('Discard changes'),
            negativeButton: translate('Keep editing'),
          },
        );
      } catch {
        return;
      }
    }
    dirty.current = false;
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
      <QueryState
        query={questions}
        errorTitle={translate('Could not load the form')}
      >
        {() => (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(312px,416px)]">
            <FormOutline
              callUuid={call.uuid}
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
                    dirty.current = false;
                    setSelection(null);
                  }}
                  onCreated={(question) => {
                    dirty.current = false;
                    setSelection({ kind: 'edit', question });
                  }}
                  onCancel={() => select(null)}
                  onDirtyChange={(value) => {
                    dirty.current = value;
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

/**
 * The call's form when the user may edit it, an explanation otherwise.
 * Staff may edit any form, shared ones too.
 */
const CallForm = ({ call }: { call: EditableCall }) => {
  const access = useFormAccess(call.compliance_checklist);
  return (
    <QueryState
      query={access}
      errorTitle={translate('Could not load the form')}
    >
      {() =>
        access.data.access === 'edit' ? (
          <EditableForm call={call} form={access.data.form} />
        ) : (
          <SharedForm call={call} />
        )
      }
    </QueryState>
  );
};

export const ApplicationFormPage = ({ call }: { call: EditableCall }) => (
  <Page>
    <PageHeader
      title={translate('Application form')}
      description={
        call.compliance_checklist
          ? translate(
              'The questions applicants answer when they apply to {call}, between the parts every application has.',
              { call: call.name },
            )
          : undefined
      }
    />
    {call.compliance_checklist ? (
      <CallForm call={call} />
    ) : (
      <NoForm call={call} />
    )}
  </Page>
);
