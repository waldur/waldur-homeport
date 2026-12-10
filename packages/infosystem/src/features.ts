/** Feature flags as the runtime configuration lists them: section → key → on. */
export type FeatureFlags = Record<string, Record<string, boolean | undefined>>;

const isOn = (features: FeatureFlags | undefined, feature: string) => {
  const [section, key] = feature.split('.');
  return Boolean(features?.[section]?.[key]);
};

/** Whether the infosystems themselves are on for the user. */
export const isInfosystemsOn = (features: FeatureFlags | undefined) =>
  isOn(features, 'infosystem.enabled');

/**
 * A module of the infosystems works only while the infosystems themselves
 * are enabled too, as the backend gates its routes.
 */
const isModuleOn = (features: FeatureFlags | undefined, module: string) =>
  isOn(features, 'infosystem.enabled') && isOn(features, module);

/** The backend switches the cost estimation off while prices are concealed. */
export const isCostEstimationOn = (features: FeatureFlags | undefined) =>
  isModuleOn(features, 'infosystem.cost_estimation') &&
  !isOn(features, 'marketplace.conceal_prices');

export const isResilienceOn = (features: FeatureFlags | undefined) =>
  isModuleOn(features, 'infosystem.resilience');

export const isDisasterRecoveryOn = (features: FeatureFlags | undefined) =>
  isModuleOn(features, 'infosystem.disaster_recovery');
