import { Offering } from 'waldur-js-client';

import { getReleaseLabel } from '@/marketplace/releases/utils';

import { ReleaseStep } from './steps/constants';
import { OfferingConfigurationFormStep } from './types';

/**
 * The order form's steps with the release picker, for an offering that
 * publishes releases: right after the plan, or before the final
 * configuration when there is no plan step. It is named as the offering
 * calls a release, and must be filled when the offering requires one.
 */
export const addReleaseStep = (
  steps: OfferingConfigurationFormStep[],
  offering: Pick<Offering, 'plugin_options'>,
): OfferingConfigurationFormStep[] => {
  const pluginOptions = offering?.plugin_options;
  if (!pluginOptions?.releases_enabled) {
    return steps;
  }
  const required = Boolean(pluginOptions.release_required);
  const step: OfferingConfigurationFormStep = {
    ...ReleaseStep,
    label: getReleaseLabel(pluginOptions),
    required,
    requiredFields: required ? ['release_version'] : [],
  };
  const planIndex = steps.findIndex(({ id }) => id === 'step-plan');
  const finalIndex = steps.findIndex(
    ({ id }) => id === 'step-final-configuration',
  );
  const at =
    planIndex >= 0
      ? planIndex + 1
      : finalIndex >= 0
        ? finalIndex
        : steps.length;
  return [...steps.slice(0, at), step, ...steps.slice(at)];
};
