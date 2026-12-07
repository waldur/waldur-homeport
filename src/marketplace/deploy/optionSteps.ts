import { OfferingOptions } from 'waldur-js-client';

import {
  getOptionGroupKeys,
  getOptionGroupLabel,
} from '@/marketplace/common/optionGroups';
import { isRequiredOptionInput } from '@/marketplace/common/optionRequired';

import { OfferingConfigurationFormStep } from './types';

/**
 * The order form's steps for the offering's inputs, made from `step`: one
 * per input group that holds a shown input, in the groups' order, or the one
 * step offerings always had when every input is in Main. A step is required
 * while it holds a shown input the form needs a value for, so that it is
 * complete only once those have one, rather than as soon as it is seen.
 */
export const getOptionSteps = (
  step: OfferingConfigurationFormStep,
  options: OfferingOptions,
  hidden: ReadonlySet<string>,
): OfferingConfigurationFormStep[] => {
  const groups = getOptionGroupKeys(options).filter(({ keys }) =>
    keys.some((key) => options.options?.[key] && !hidden.has(key)),
  );
  const withInputs = (
    groupStep: OfferingConfigurationFormStep,
    keys: string[],
  ): OfferingConfigurationFormStep => {
    const requiredFields = keys
      .filter(
        (key) =>
          !hidden.has(key) && isRequiredOptionInput(options.options?.[key]),
      )
      .map((key) => `attributes.${key}`);
    return {
      ...groupStep,
      fields: keys.map((key) => `attributes.${key}`),
      required: requiredFields.length > 0,
      requiredFields,
    };
  };
  // Inputs all in Main: the one step offerings always had.
  if (groups.length === 1 && groups[0].group === 'main') {
    return [withInputs(step, groups[0].keys)];
  }
  return groups.map(({ group, keys }) =>
    withInputs(
      {
        ...step,
        // Main keeps the step's id however many groups are shown, so that
        // showing another group does not remount the step in use.
        id: group === 'main' ? step.id : `step-options-${group}`,
        label: getOptionGroupLabel(group),
        params: { ...(step.params || {}), group },
      },
      keys,
    ),
  );
};
