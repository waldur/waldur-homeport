import { translate } from 'waldur-i18n-runtime';
import { useModal } from 'waldur-ui';

/**
 * Asks before a copy replaces a form of the call's own, saying what becomes
 * of it; false when the user declines.
 */
export const useConfirmReplaceForm = () => {
  const { confirm } = useModal();
  return async (form: string | null | undefined, message: string) => {
    try {
      await confirm(translate('Replace {form}?', { form }), message, {
        positiveButton: translate('Replace form'),
        negativeButton: translate('Cancel'),
      });
      return true;
    } catch {
      return false;
    }
  };
};
