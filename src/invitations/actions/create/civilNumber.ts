import { ENV } from '@/core/config';
import { isFeatureVisible } from '@/features/connect';
import { InvitationsFeatures } from '@/FeaturesEnums';

/** Whether to ask for the invited person's civil number. The backend drops it
 * without an error unless its settings allow it, so asking would promise a
 * check that never happens. A backend that does not say is asked as before. */
export const isCivilNumberAsked = (): boolean => {
  const allowed = ENV.plugins.WALDUR_CORE.INVITATION_ALLOWED_FIELDS;
  return (
    !isFeatureVisible(InvitationsFeatures.conceal_civil_number) &&
    (!allowed || allowed.includes('civil_number'))
  );
};

/** The civil number column of the invite dialog; undefined leaves it out. */
export const getCivilNumberOptions = () =>
  isCivilNumberAsked()
    ? {
        label: ENV.plugins.WALDUR_CORE.INVITATION_CIVIL_NUMBER_LABEL,
        required: isFeatureVisible(InvitationsFeatures.civil_number_required),
      }
    : undefined;
