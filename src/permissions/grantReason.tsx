import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';

/**
 * Whether call and proposal teams record and show why a role is granted.
 * On by default; turned off, the add-member dialog has no reason field and
 * the team list no column, while the backend still keeps reasons set through
 * the API.
 */
export const isGrantReasonEnabled = () =>
  isFeatureVisible(MarketplaceFeatures.show_call_grant_reason);
