import { ComponentProps } from 'react';

import { OrderStartDateRow as SharedOrderStartDateRow } from 'waldur-marketplace';

import { ENV } from '@/core/config';
import { useOrderFormData } from '@/marketplace/deploy/selectors';

/** The shared start date, in the project being ordered in. */
export const OrderStartDateRow = ({
  offering,
}: Pick<ComponentProps<typeof SharedOrderStartDateRow>, 'offering'>) => {
  const { project } = useOrderFormData();
  return ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE ? (
    <SharedOrderStartDateRow offering={offering} project={project} />
  ) : null;
};
