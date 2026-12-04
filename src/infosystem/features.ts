import {
  isCostEstimationOn,
  isDisasterRecoveryOn,
  isResilienceOn,
} from 'waldur-infosystem';

import { ENV } from '@/core/config';

// The checks are shared with the micro-apps (waldur-infosystem); the portal
// reads the flags from its runtime configuration.
export const isCostEstimationVisible = () => isCostEstimationOn(ENV.FEATURES);

export const isResilienceVisible = () => isResilienceOn(ENV.FEATURES);

export const isDisasterRecoveryVisible = () =>
  isDisasterRecoveryOn(ENV.FEATURES);
