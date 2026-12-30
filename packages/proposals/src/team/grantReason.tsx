import { FC } from 'react';
import { StringGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';

/** The backend's limit on a grant's reason. */
const GRANT_REASON_MAX_LENGTH = 500;

/** The `reason` to send with a grant: trimmed, and left out when empty. */
export const grantReasonPayload = (reason?: string): { reason?: string } => {
  const value = reason?.trim();
  return value ? { reason: value } : {};
};

/** Optional "Reason" field of an add-member dialog, sent as `reason`. */
export const GrantReasonGroup: FC = () => (
  <StringGroup
    name="reason"
    label={translate('Reason')}
    description={translate(
      'Optional. Why the role is granted, such as the reference of the signed contract. Shown in the team list and kept in the audit log.',
    )}
    placeholder={translate('For example, contract EHPC-2026-123')}
    maxLength={GRANT_REASON_MAX_LENGTH}
  />
);
