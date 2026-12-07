import { Offering } from 'waldur-js-client';

import { StepDefinition, StepComponentProps } from 'waldur-wizard';

export interface FormStepProps extends StepComponentProps {
  offering: Offering;
  previewMode?: boolean;
}

export type OfferingConfigurationFormStep = StepDefinition<FormStepProps> & {
  /**
   * Whether the step applies, judged by the offering the order form was opened
   * for rather than the one chosen in it. The Cloud region step switches the
   * offering; judged by the chosen one, it would hide itself as soon as it did.
   */
  isActiveForEntry?: (entryOffering: Offering) => boolean;
};

export interface CheckoutSummaryProps {
  offering: Offering;
  updateMode?: boolean;
}
