import { formatAmount } from 'waldur-i18n-runtime';
import {
  FeatureFlags,
  isCostEstimationOn,
  isDisasterRecoveryOn,
} from 'waldur-infosystem';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { mergeFeatureFlags, useCurrentUser } from 'waldur-shell';

/**
 * What the deployment's runtime configuration says, read once before the
 * pages render (see App): the currency every price is shown in, and the
 * feature flags. Kept here rather than passed down, because plain modules
 * (the scenario's price texts) format money too, as the portal's do from
 * its ENV.
 */
let currency = 'EUR';
let deploymentFeatures: FeatureFlags | undefined;
// The signed-in user's own values of the user-scoped flags (/users/me/),
// which feature rules set per user: laid over the deployment's, as the
// portal and the app launcher do.
let userFeatures: Record<string, Record<string, boolean>> | undefined;

const features = (): FeatureFlags =>
  mergeFeatureFlags(
    (deploymentFeatures ?? {}) as Record<string, Record<string, boolean>>,
    userFeatures,
  );

/** Takes the signed-in user's flags; call it inside the AppShell. */
export const useUserFeatures = () => {
  userFeatures = useCurrentUser()?.features;
};

export const loadRuntime = async () => {
  const config = await fetchRuntimeConfig();
  currency = (config.plugins?.WALDUR_CORE?.CURRENCY_NAME as string) || currency;
  deploymentFeatures = config.FEATURES as FeatureFlags;
  return config;
};

export const getCurrency = () => currency;

/** An amount in the deployment's currency, as the portal shows prices. */
export const defaultCurrency = (
  value,
  shorten = false,
  signed = false,
): string | null | undefined =>
  formatAmount(value, currency, { shorten, signed });

export const isCostEstimationVisible = () => isCostEstimationOn(features());

export const isDisasterRecoveryVisible = () => isDisasterRecoveryOn(features());
