import { translate } from 'waldur-i18n-runtime';

/**
 * Tooltip explaining why a call's fields are read-only, for the disabled edit
 * controls on the call-edit tabs. Only ever called when the call is
 * read-only, and state is the archived case, so anything else is a
 * permission block: draft and active calls are editable by whoever holds
 * UPDATE_CALL.
 */
export const getCallReadOnlyReason = (call?: { state?: string }): string =>
  call?.state === 'archived'
    ? translate('This call is archived and cannot be edited.')
    : translate('You do not have permission to edit this call.');
