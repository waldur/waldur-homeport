import { formatJsxTemplate, translate } from '@/i18n';
import { DeployPageTotalCard } from '@/marketplace/deploy/DeployPageTotalCard';
import { CheckoutSummaryProps } from '@/marketplace/deploy/types';
import { OrderSubmitButton } from '@/marketplace/details/OrderSubmitButton';

import { GpuPriceNotice } from './GpuPriceNotice';

export const CheckoutSummary = ({ offering }: CheckoutSummaryProps) => (
  <DeployPageTotalCard
    offering={offering}
    header={
      <h5 className="font-normal text-quaternary mb-0">
        {offering.scope_name
          ? translate(
              'Charged as part of {name}.',
              {
                name: <strong>{offering.scope_name}</strong>,
              },
              formatJsxTemplate,
            )
          : // An aggregate has no tenant until the Cloud region step picks one.
            translate('Charged as part of the private cloud you choose.')}
      </h5>
    }
  >
    <GpuPriceNotice offering={offering} />
    <OrderSubmitButton />
  </DeployPageTotalCard>
);
