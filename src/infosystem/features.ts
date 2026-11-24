import { isFeatureVisible } from '@/features/connect';
import { InfosystemFeatures, MarketplaceFeatures } from '@/FeaturesEnums';

/**
 * A module of the infosystems works only while the infosystems themselves
 * are enabled too, as the backend gates its routes.
 */
const isInfosystemModuleVisible = (module: InfosystemFeatures) =>
  isFeatureVisible(InfosystemFeatures.enabled) && isFeatureVisible(module);

/** The backend switches the cost estimation off while prices are concealed. */
export const isCostEstimationVisible = () =>
  isInfosystemModuleVisible(InfosystemFeatures.cost_estimation) &&
  !isFeatureVisible(MarketplaceFeatures.conceal_prices);

export const isResilienceVisible = () =>
  isInfosystemModuleVisible(InfosystemFeatures.resilience);

export const isDisasterRecoveryVisible = () =>
  isInfosystemModuleVisible(InfosystemFeatures.disaster_recovery);
