import { useEffect } from 'react';
import { useFormState } from 'react-final-form';
import { translate } from 'waldur-i18n-runtime';
import { useModal } from 'waldur-ui';

export interface UnsavedChangesGuardProps {
  /**
   * Has the page's router ask before the page is left: `leave` resolves to
   * whether it may be. Returns the release. Keep its identity stable.
   */
  block(leave: () => Promise<boolean>): () => void;
  /**
   * Which dirty fields count as unsaved work. Fields a page fills on its own,
   * rather than the user typing them, can be left out. All by default.
   */
  isTracked?: (field: string) => boolean;
  /**
   * Also ask before a refresh or closing the tab. That prompt is the
   * browser's own: its wording and buttons cannot be changed.
   */
  warnOnUnload?: boolean;
  /** What leaving does to the changes, where it does not lose them all. */
  message?: string;
}

/** Whether any tracked field differs from the form's starting values. */
export const hasUnsavedChanges = (
  dirtyFields: Record<string, boolean>,
  isTracked?: (field: string) => boolean,
) =>
  Object.keys(dirtyFields).some(
    (field) => dirtyFields[field] && (!isTracked || isTracked(field)),
  );

/** Asks before leaving a form with unsaved changes. Render inside the form. */
export const UnsavedChangesGuard = ({
  block,
  isTracked,
  warnOnUnload,
  message,
}: UnsavedChangesGuardProps) => {
  const { confirm } = useModal();
  const { dirtyFields, submitting, submitSucceeded, dirtySinceLastSubmit } =
    useFormState({
      subscription: {
        dirtyFields: true,
        submitting: true,
        submitSucceeded: true,
        dirtySinceLastSubmit: true,
      },
    });

  // A submit that succeeded saved what was there; a change made after it is
  // unsaved again.
  const blocking =
    hasUnsavedChanges(dirtyFields, isTracked) &&
    !submitting &&
    (!submitSucceeded || dirtySinceLastSubmit);

  useEffect(() => {
    if (!blocking) return;

    return block(async () => {
      try {
        await confirm(
          translate('Unsaved changes'),
          message ??
            translate(
              'You have unsaved changes. If you leave this page, your changes will be lost.',
            ),
          {
            size: 'sm',
            positiveButtonVariant: 'warning',
            positiveButton: translate('Leave page'),
            negativeButton: translate('Stay'),
          },
        );
        return true;
      } catch {
        return false;
      }
    });
  }, [blocking, block, confirm, message]);

  useEffect(() => {
    if (!blocking || !warnOnUnload) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers only prompt when returnValue is set.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [blocking, warnOnUnload]);

  return null;
};
