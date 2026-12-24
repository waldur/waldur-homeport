import { translate } from 'waldur-i18n-runtime';
import { ModalService } from 'waldur-ui';

// The editor's open question, kept here so that leaving the page, not only
// switching questions, asks before its changes are lost.
let unsaved = false;
// What has the changes, when it is not a form's question.
let unsavedMessage: string | undefined;

export const setUnsavedChanges = (value: boolean, message?: string) => {
  unsaved = value;
  unsavedMessage = value ? message : undefined;
};

export const hasUnsavedChanges = () => unsaved;

/**
 * Whether the open question may be left: at once without unsaved changes,
 * otherwise once the user agrees to discard them.
 */
export const confirmDiscard = async (): Promise<boolean> => {
  if (!unsaved) {
    return true;
  }
  try {
    await ModalService.confirm(
      translate('Discard your changes?'),
      unsavedMessage ??
        translate('The question has changes that are not saved.'),
      {
        positiveButton: translate('Discard changes'),
        negativeButton: translate('Keep editing'),
      },
    );
  } catch {
    return false;
  }
  unsaved = false;
  unsavedMessage = undefined;
  return true;
};
