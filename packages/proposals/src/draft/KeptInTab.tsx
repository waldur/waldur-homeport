import {
  hashKey,
  QueryKey,
  useIsFetching,
  useQueryClient,
} from '@tanstack/react-query';
import { FormApi } from 'final-form';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useFormState } from 'react-final-form';
import { translate } from 'waldur-i18n-runtime';
import { AlertItem, BaseButton } from 'waldur-ui';

/** An answer not saved, with the saved one it was typed over. */
interface DraftAnswer {
  value: unknown;
  saved: unknown;
  /** The version it was changed from, where the form tells them apart. */
  from?: unknown;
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

export const holdsKeptInTab = (key: string) => Boolean(readDraft(key));

export const clearKeptInTab = (key: string | undefined) => {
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
export const isKeptInTab = (question: DraftQuestion) =>
  !FILE_TYPES.has(question.question_type ?? '') &&
  !(question.children ?? []).some((child) =>
    FILE_TYPES.has(child.question_type ?? ''),
  );

// A text emptied may be held as nothing, and read back as an empty one.
const plain = (value: unknown) =>
  JSON.stringify(value === '' ? null : (value ?? null));

const same = (a: unknown, b: unknown) => a === b || plain(a) === plain(b);

const WRITE_DELAY = 300;

const discardKept = (form: FormApi, fields: string[]) => {
  const saved = form.getState().initialValues ?? {};
  form.batch(() => fields.forEach((field) => form.change(field, saved[field])));
};

/**
 * In a form: keeps what is typed and not saved yet in the tab's
 * `sessionStorage`, so that the browser's back and forward, a reload or a
 * session that expires lose none of it. Each value is kept with the saved one
 * it was typed over, and brought back, saying so, when the form opens again:
 * once what the form shows is read afresh, and only where the saved value is
 * still the one it was typed over. One saved since, elsewhere, wins. A save
 * that succeeds clears what was kept, as does Discard. With `versions` the
 * typed value is always brought back, and the form is told which version it
 * was changed from, to have the user pick one.
 */
export const KeptInTab = ({
  storageKey,
  formerKey,
  fields: names,
  reads,
  versions,
  onDiscard = discardKept,
}: {
  /** One per user and form, with the user's uuid in it, under
   * `USER_SESSION_PREFIX`: signing out on purpose forgets it then. */
  storageKey: string;
  /** A key the same form had before, whose values are taken over. */
  formerKey?: string;
  /** The fields kept. Leave files out (`isKeptInTab`). */
  fields: string[];
  /** The queries the form's starting values come from, each with its data as
   * the form is drawn from it now. */
  reads: { queryKey: QueryKey; data: unknown }[];
  /** For a form that saves over a newer version only when told to: the
   * version a field was changed from, and taking one back. Stable. */
  versions?: {
    of(field: string): { value: unknown } | undefined;
    takeBack(field: string, version: any): void;
  };
  /** What Discard does to the form, if not to put `fields` back as saved. */
  onDiscard?(form: FormApi, fields: string[]): void;
}) => {
  const form = useForm();
  const queryClient = useQueryClient();
  const { values, initialValues, submitSucceeded, dirtySinceLastSubmit } =
    useFormState({
      subscription: {
        values: true,
        initialValues: true,
        submitSucceeded: true,
        dirtySinceLastSubmit: true,
      },
    });
  const hashes = reads.map(({ queryKey }) => hashKey(queryKey));
  // Draws this again as a read ends, whether or not it changed anything.
  useIsFetching({ predicate: (query) => hashes.includes(query.queryHash) });
  // By name, so that the questions read again (as a save or a decline
  // does) write nothing by themselves.
  const fieldNames = names.join(' ');
  const fields = useMemo(
    () => (fieldNames ? fieldNames.split(' ') : []),
    [fieldNames],
  );
  // Not the form's `dirty`: a form may mirror lists saved elsewhere.
  const unsaved = fields.some(
    (field) => !same(values[field], initialValues?.[field]),
  );
  const [notice, setNotice] = useState<'restored' | 'some' | 'none' | null>(
    null,
  );
  const ready = useRef(false);
  // A write not made yet, made at once when the form goes.
  const pending = useRef<(() => void) | null>(null);
  const other = formerKey !== storageKey ? formerKey : undefined;

  // Once, as the form opens: once its answers are read afresh, and its
  // fields are in (a value set before a field subscribes is not drawn).
  // Tried after each render until then.
  useEffect(() => {
    if (ready.current) return;
    const timer = setTimeout(() => {
      // Not while reading, nor once read and not drawn yet, nor where a read
      // failed. Compared by identity: the fields and the saved answers here
      // must come from the very data the cache now holds, or what was kept
      // would be judged by older ones and dropped.
      const drawn = reads.every(
        ({ queryKey, data }) =>
          data !== undefined &&
          queryClient.getQueryState(queryKey)?.fetchStatus !== 'fetching' &&
          queryClient.getQueryData(queryKey) === data,
      );
      if (!drawn) return;
      ready.current = true;
      const draft = readDraft(storageKey) ?? readDraft(other);
      clearKeptInTab(other);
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
        } else if (versions && answer.from) {
          versions.takeBack(field, answer.from);
          restore.push([field, answer.value]);
        } else {
          dropped = true;
        }
      });
      if (!restore.length) {
        clearKeptInTab(storageKey);
        if (dropped) setNotice('none');
        return;
      }
      form.batch(() =>
        restore.forEach(([field, value]) => form.change(field, value)),
      );
      setNotice(dropped ? 'some' : 'restored');
    });
    return () => clearTimeout(timer);
  });

  useEffect(() => {
    if (!ready.current) return;
    const save = () => {
      pending.current = null;
      clearKeptInTab(other);
      const state = form.getState();
      // The answers changed from the saved ones, with what they replace.
      const saved = state.initialValues ?? {};
      const changed = fields.filter(
        (field) => !same(state.values[field], saved[field]),
      );
      if (
        !changed.length ||
        (state.submitSucceeded && !state.dirtySinceLastSubmit)
      ) {
        clearKeptInTab(storageKey);
        return;
      }
      writeDraft(
        storageKey,
        Object.fromEntries(
          changed.map((field) => {
            const from = versions?.of(field);
            return [
              field,
              {
                value: state.values[field] ?? null,
                saved: (from ? from.value : saved[field]) ?? null,
                ...(from && { from }),
              },
            ];
          }),
        ),
      );
    };
    pending.current = save;
    const timer = setTimeout(save, WRITE_DELAY);
    return () => clearTimeout(timer);
  }, [
    form,
    storageKey,
    other,
    fields,
    versions,
    values,
    initialValues,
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
  if (!notice || !unsaved) return null;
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
            clearKeptInTab(storageKey);
            onDiscard(form, fields);
            setNotice(null);
          }}
        />
      }
    />
  );
};
