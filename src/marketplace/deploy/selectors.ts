import { useFormState } from 'react-final-form';

import { DeployFormData } from '../common/types';
import { useShouldConcealPrices } from '../common/useShouldConcealPrices';

export const useOrderFormData = () => {
  const { values } = useFormState<DeployFormData>({
    subscription: { values: true },
  });
  return values;
};

/**
 * Whether the order form hides prices: by the project's billing visibility
 * for the user once a project is chosen, and by the organization's
 * "nobody in the project" setting before that.
 */
export const useConcealOrderFormPrices = () => {
  const { customer, project } = useOrderFormData();
  const concealForProject = useShouldConcealPrices(
    project?.uuid,
    customer?.uuid,
  );
  return (
    concealForProject || customer?.display_billing_info_in_projects === false
  );
};
