import { FC } from 'react';

import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { StringGroup } from '@/form';
import { translate } from '@/i18n';

/**
 * Whether call and proposal teams record and show why a role is granted.
 * On by default; turned off, the add-member dialog has no reason field and
 * the team list no column, while the backend still keeps reasons set through
 * the API.
 */
export const isGrantReasonEnabled = () =>
  isFeatureVisible(MarketplaceFeatures.show_call_grant_reason);

/** The backend's limit on a grant's reason. */
const GRANT_REASON_MAX_LENGTH = 500;

/** The `reason` to send with a grant: trimmed, and left out when empty. */
export const grantReasonPayload = (reason?: string): { reason?: string } => {
  const value = reason?.trim();
  return value ? { reason: value } : {};
};

/** Optional "Reason" field of an add-member dialog, sent as `reason`. */
export const GrantReasonGroup: FC<{ disabled?: boolean }> = ({ disabled }) =>
  isGrantReasonEnabled() ? (
    <StringGroup
      name="reason"
      label={translate('Reason')}
      description={translate(
        'Optional. Why the role is granted, such as the reference of the signed contract. Shown in the team list and kept in the audit log.',
      )}
      placeholder={translate('For example, contract EHPC-2026-123')}
      maxLength={GRANT_REASON_MAX_LENGTH}
      disabled={disabled}
    />
  ) : null;
