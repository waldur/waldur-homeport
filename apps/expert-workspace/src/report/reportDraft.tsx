import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useFormState } from 'react-final-form';
import { USER_SESSION_PREFIX } from 'waldur-auth-core';
import { translate } from 'waldur-i18n-runtime';
import {
  ChecklistStep,
  complianceFieldName,
  stepChecklistQuery,
} from 'waldur-proposals';
import { AlertItem, BaseButton } from 'waldur-ui';

/**
 * A report form's answers not saved yet, kept in the tab's
 * `sessionStorage` so that the browser's back and forward, a reload or a
 * card let go of lose none of them: the app router guards its own links
 * only. Kept per user and per report: the slot, or the step of the
 * proposal for a report with no slot yet. Under the user's session data,
 * which signing out on purpose forgets (waldur-auth-core); a session that
 * expires keeps it for the user's return.
 */
const PREFIX = `${USER_SESSION_PREFIX}expert-workspace/report-draft:`;

export const reportDraftKey = (
  userUuid: string | undefined,
  proposalUuid: string,
  callStepUuid: string,
  contributionUuid?: string,
) =>
  userUuid
    ? contributionUuid
      ? `${PREFIX}${userUuid}:${contributionUuid}`
      : `${PREFIX}${userUuid}:${proposalUuid}:${callStepUuid}`
    : undefined;

/** An answer not saved, with the saved one it was typed over. */
interface DraftAnswer {
  value: unknown;
  saved: unknown;
}

type Draft = Record<string, DraftAnswer>;

// Storage can be full or refused (a private window): a draft is a
// convenience, never an error.
const readDraft = (key: string | undefined): Draft | null => {
  if (!key) return null;
  try {
    const draft = JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
    return draft && typeof draft === 'object' && !Array.isArray(draft)
      ? draft
      : null;
  } catch {
    return null;
  }
};

const writeDraft = (key: string, draft: Draft) => {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    /* not kept */
  }
};

export const clearReportDraft = (key: string | undefined) => {
  if (!key) return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    /* nothing kept */
  }
};

const FILE_TYPES = new Set(['file', 'multiple_files']);

interface DraftQuestion {
  uuid: string;
  question_type?: string;
  children?: { question_type?: string }[];
}

/** Plain answers only: a file, or a group with files in it, is not kept. */
const keepsAnswer = (question: DraftQuestion) =>
  !FILE_TYPES.has(question.question_type ?? '') &&
  !(question.children ?? []).some((child) =>
    FILE_TYPES.has(child.question_type ?? ''),
  );

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const WRITE_DELAY = 300;

/**
 * In an editable report form: keeps its answers not saved yet while it
 * holds any, each with the saved answer it was typed over, and brings them
 * back, saying so, when the form opens again: once the form's answers are
 * read afresh, and only those whose saved answer is still the one they
 * were typed over. One saved since, elsewhere, wins. A save that succeeds
 * clears the draft, as does Discard. A report's slot takes over the draft
 * of the blank report it was (`blankKey`), made before a save or a file
 * made the slot.
 */
export const ReportDraft = ({
  draftKey,
  blankKey,
  proposalUuid,
  step,
  contributionUuid,
}: {
  draftKey: string;
  /** The blank report's key, for a report with its slot now. */
  blankKey?: string;
  proposalUuid: string;
  step: ChecklistStep;
  contributionUuid?: string;
}) => {
  const form = useForm();
  const queryClient = useQueryClient();
  const { values, dirty, submitSucceeded, dirtySinceLastSubmit } = useFormState(
    {
      subscription: {
        values: true,
        dirty: true,
        submitSucceeded: true,
        dirtySinceLastSubmit: true,
      },
    },
  );
  // The form opens only once its questions are read: the same query.
  const query = stepChecklistQuery(proposalUuid, step, contributionUuid);
  const { data, isFetching, dataUpdatedAt } = useQuery(query);
  // By name, so that the questions read again (as a save or a decline
  // does) write nothing by themselves.
  const fieldNames = ((data?.questions ?? []) as DraftQuestion[])
    .filter(keepsAnswer)
    .map(complianceFieldName)
    .join(' ');
  const fields = useMemo(
    () => (fieldNames ? fieldNames.split(' ') : []),
    [fieldNames],
  );
  const [notice, setNotice] = useState<'restored' | 'some' | 'none' | null>(
    null,
  );
  const ready = useRef(false);
  // A write not made yet, made at once when the form goes.
  const pending = useRef<(() => void) | null>(null);
  const other = blankKey !== draftKey ? blankKey : undefined;

  // Once, as the form opens: once its answers are read afresh, and its
  // fields are in (a value set before a field subscribes is not drawn).
  useEffect(() => {
    if (ready.current || isFetching) return;
    const timer = setTimeout(() => {
      // Still reading, or read and not drawn yet: the form's answers are
      // not the fresh ones yet.
      const read = queryClient.getQueryState(query.queryKey);
      if (
        read?.fetchStatus === 'fetching' ||
        read?.dataUpdatedAt !== dataUpdatedAt
      ) {
        return;
      }
      ready.current = true;
      const draft = readDraft(draftKey) ?? readDraft(other);
      clearReportDraft(other);
      if (!draft) return;
      const saved = form.getState().initialValues ?? {};
      const restore: [string, unknown][] = [];
      let dropped = false;
      fields.forEach((field) => {
        const answer = draft[field];
        if (!answer || typeof answer !== 'object' || !('value' in answer)) {
          return;
        }
        // Saved as typed: nothing to bring back. Typed into meanwhile: the
        // new answer stays.
        if (same(answer.value, saved[field])) return;
        if (!same(form.getState().values[field], saved[field])) return;
        if (same(answer.saved, saved[field])) {
          restore.push([field, answer.value]);
        } else {
          dropped = true;
        }
      });
      if (!restore.length) {
        clearReportDraft(draftKey);
        if (dropped) setNotice('none');
        return;
      }
      form.batch(() =>
        restore.forEach(([field, value]) => form.change(field, value)),
      );
      setNotice(dropped ? 'some' : 'restored');
    });
    return () => clearTimeout(timer);
    // Once the read is in; the form and its key are as they opened.
  }, [isFetching, dataUpdatedAt]);

  useEffect(() => {
    if (!ready.current) return;
    const save = () => {
      pending.current = null;
      clearReportDraft(other);
      const state = form.getState();
      if (
        !state.dirty ||
        (state.submitSucceeded && !state.dirtySinceLastSubmit)
      ) {
        clearReportDraft(draftKey);
        return;
      }
      // The answers changed from the saved ones, with what they replace.
      const saved = state.initialValues ?? {};
      writeDraft(
        draftKey,
        Object.fromEntries(
          fields
            .filter((field) => !same(state.values[field], saved[field]))
            .map((field) => [
              field,
              {
                value: state.values[field] ?? null,
                saved: saved[field] ?? null,
              },
            ]),
        ),
      );
    };
    pending.current = save;
    const timer = setTimeout(save, WRITE_DELAY);
    return () => clearTimeout(timer);
  }, [
    form,
    draftKey,
    other,
    fields,
    values,
    dirty,
    submitSucceeded,
    dirtySinceLastSubmit,
  ]);

  useEffect(() => {
    const flush = () => pending.current?.();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  if (notice === 'none') {
    return (
      <AlertItem
        variant="info"
        type="floating"
        className="mb-3"
        title={translate(
          'Your answers not saved yet were changed and saved elsewhere since, so the form shows the saved version.',
        )}
        onDismiss={() => setNotice(null)}
      />
    );
  }
  if (!notice || !dirty) return null;
  return (
    <AlertItem
      variant="info"
      type="floating"
      className="mb-3"
      title={
        notice === 'some'
          ? translate(
              'Restored your answers not saved yet. Some were changed and saved elsewhere since, so those show the saved version.',
            )
          : translate('Restored your answers not saved yet.')
      }
      actions={
        <BaseButton
          label={translate('Discard')}
          variant="tertiary"
          size="sm"
          onClick={() => {
            pending.current = null;
            clearReportDraft(draftKey);
            // The form keeps changed answers as it starts over (after a
            // save): here they are what goes.
            form.setConfig('keepDirtyOnReinitialize', false);
            form.reset();
            form.setConfig('keepDirtyOnReinitialize', true);
            setNotice(null);
          }}
        />
      }
    />
  );
};
