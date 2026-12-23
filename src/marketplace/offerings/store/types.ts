import {
  CascadeConfig,
  ComponentFormulaConfig,
  ComponentMultiplierConfig,
  ComponentSumConfig,
  OptionDefaultConfigs,
  ResourceReferenceConfig,
  OptionVisibleIfOperatorEnum,
} from 'waldur-js-client';

import { OptionTransform } from '@/marketplace/common/optionTransform';
import { Option } from '@/marketplace/common/registry';

export interface PlanFormData {
  archived: boolean;
  name: string;
  unit: Option;
  unit_price: number;
  prices: { [key: string]: number };
  quotas: { [key: string]: number };
  description?: string;
  article_code?: string;
  billing_mode?: Option;
  uuid?: string;
}

export interface OptionFormData {
  name: string;
  label: string;
  type: Option;
  choices: string;
  cascade_config?: CascadeConfig;
  component_multiplier_config?: ComponentMultiplierConfig;
  component_formula_config?: ComponentFormulaConfig;
  component_sum_config?: ComponentSumConfig;
  default_configs?: OptionDefaultConfigs;
  resource_reference_config?: ResourceReferenceConfig;
  validators?: Array<{
    type: Option | string;
    target_field: Option | string;
  }>;
  visible_if?: {
    field?: string;
    operator?: OptionVisibleIfOperatorEnum;
    values?: Array<boolean | string>;
  };
  unique?: boolean;
  // The order form's step the input is in; Main when unset.
  group?: string;
  pattern?: string;
  pattern_error?: string;
  transform?: OptionTransform | null;
  display_limit_config?: {
    component_type?: string | null;
  };
}

export type OfferingLimits = Record<string, { min: number; max: number }>;
