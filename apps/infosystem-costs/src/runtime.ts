import { formatAmount } from 'waldur-i18n-runtime';
import {
  FeatureFlags,
  isCostEstimationOn,
  isDisasterRecoveryOn,
} from 'waldur-infosystem';
import { fetchRuntimeConfig } from 'waldur-runtime-config';

/**
 * What the deployment's runtime configuration says, read once before the
 * pages render (see App): the currency every price is shown in, and the
 * feature flags. Kept here rather than passed down, because plain modules
 * (the scenario's price texts) format money too, as the portal's do from
 * its ENV.
 */
let currency = 'EUR';
let features: FeatureFlags | undefined;

export const loadRuntime = async () => {
  const config = await fetchRuntimeConfig();
  currency = (config.plugins?.WALDUR_CORE?.CURRENCY_NAME as string) || currency;
  features = config.FEATURES as FeatureFlags;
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

export const isCostEstimationVisible = () => isCostEstimationOn(features);

export const isDisasterRecoveryVisible = () => isDisasterRecoveryOn(features);
