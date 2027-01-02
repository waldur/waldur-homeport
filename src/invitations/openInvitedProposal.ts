import { appUrl, isAppOffered } from '@/core/microApps';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';

import { InvitationScope } from './getInvitationLandingState';

const APPLICANT_APP = 'applicant-workspace';

/**
 * Takes a user who has just accepted an invitation to a proposal to it in the
 * Applicant workspace, when that app is offered to them. Returns whether it
 * did. Call it with the user read again: the new role may be what offers the
 * app. The app asks for the terms of service itself.
 */
export const openInvitedProposal = (
  invitation: InvitationScope | undefined,
): boolean => {
  if (
    invitation?.scope_type !== 'proposal' ||
    !invitation.scope_uuid ||
    // The app needs it too: visibleTo.features in its package.json.
    !isFeatureVisible(MarketplaceFeatures.show_call_management_functionality) ||
    !isAppOffered(APPLICANT_APP)
  ) {
    return false;
  }
  // Replaced: Back must not return to a used invitation.
  window.location.replace(
    appUrl(APPLICANT_APP, `proposals/${invitation.scope_uuid}/`),
  );
  return true;
};
