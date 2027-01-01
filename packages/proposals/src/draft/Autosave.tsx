import { useEffect, useRef } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { LinkButton } from 'waldur-ui';

/** How long after the last change it is saved. */
const QUIET = 2_000;
/** Someone who never pauses is saved this often. */
const LONGEST = 20_000;
/** The waits after a save that failed, the last one repeated. */
const RETRIES = [5_000, 15_000, 30_000, 60_000];

export interface AutosaveState {
  saving: boolean;
  /** How many saves in a row failed, and when the next is due. */
  failures: number;
  retryAt: number;
  /** Why the last save was refused, where trying again would not help. */
  refusal?: string;
}

export const AUTOSAVE_IDLE: AutosaveState = {
  saving: false,
  failures: 0,
  retryAt: 0,
};

export const afterFailure = (
  failures: number,
  now = Date.now(),
): AutosaveState => ({
  saving: false,
  failures: failures + 1,
  retryAt: now + RETRIES[Math.min(failures, RETRIES.length - 1)],
});

/** Saves a while after the last change, and again after a failure. Render
 * inside the form; draws nothing. */
export const Autosave = ({
  pending,
  paused,
  values,
  state: { failures, retryAt },
  save,
}: {
  /** There is something to save. */
  pending: boolean;
  /** Another save runs, or a file is uploading. */
  paused: boolean;
  /** The form's values: each change starts the wait again. */
  values: unknown;
  state: AutosaveState;
  save(): void;
}) => {
  const since = useRef<number | undefined>(undefined);
  const saveNow = useRef(save);
  saveNow.current = save;
  const active = pending && !paused;

  useEffect(() => {
    if (!pending) since.current = undefined;
    if (!active) return;
    const now = Date.now();
    since.current ??= now;
    const quiet = Math.min(QUIET, Math.max(0, since.current + LONGEST - now));
    const timer = setTimeout(
      () => {
        since.current = undefined;
        saveNow.current();
      },
      Math.max(quiet, retryAt - now),
    );
    return () => clearTimeout(timer);
  }, [pending, active, values, retryAt]);

  // Back online, or the tab put away: no reason to wait.
  const failed = failures > 0;
  useEffect(() => {
    if (!active) return;
    const onOnline = () => failed && saveNow.current();
    const onHidden = () =>
      document.visibilityState === 'hidden' && !failed && saveNow.current();
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [active, failed]);

  return null;
};

export const SAVE_CONFLICTS_ID = 'proposal-save-conflicts';

/** Whether what the form holds is saved, in a word, and what to do if not. */
export const AutosaveStatus = ({
  state: { saving, failures, refusal },
  conflicts,
  pending,
  unsaved,
  invalid,
}: {
  state: AutosaveState;
  conflicts: number;
  /** There is something to save now. */
  pending: boolean;
  /** The form holds something not saved, whether or not it can be. */
  unsaved: boolean;
  /** Some of it is refused until it is corrected. */
  invalid: boolean;
}) => {
  const problem = conflicts
    ? translate('Not saved: someone else changed the same field.')
    : failures && pending
      ? translate('Not saved. Trying again…')
      : refusal && unsaved
        ? translate('Not saved: {reason}', { reason: refusal })
        : undefined;
  const text =
    problem ??
    (saving
      ? translate('Saving…')
      : pending
        ? translate('Not saved yet')
        : invalid
          ? translate('Saved, except the fields marked as invalid.')
          : unsaved
            ? translate('Saved, except what is not filled in completely.')
            : translate('Saved'));
  return (
    <div className="mt-1.5 text-center text-sm" data-testid="autosave-status">
      <p
        role="status"
        className={problem ? 'mb-0 text-danger' : 'mb-0 text-quaternary'}
      >
        {text}
      </p>
      {conflicts > 0 && (
        <LinkButton
          onClick={() => {
            const notice = document.getElementById(SAVE_CONFLICTS_ID);
            notice?.scrollIntoView?.({ block: 'center' });
            notice?.focus({ preventScroll: true });
          }}
        >
          {translate('Choose which to keep')}
        </LinkButton>
      )}
    </div>
  );
};
