import { formatDate } from '@/core/dateUtils';
import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import {
  useConcealOrderFormPrices,
  useOrderFormData,
} from '@/marketplace/deploy/selectors';
import { CheckoutSummaryProps } from '@/marketplace/deploy/types';
import { getScheduledPriceDate } from '@/marketplace/details/plan/scheduledPrice';

import { FlavorGpu, getFlavorGpus, useGpuBilling } from './flavorGpus';

const perHour = (price: number) =>
  translate('{price} per hour', { price: defaultCurrency(price) });

const getPriceText = ({ hourlyPrice, scheduledHourlyPrice }: FlavorGpu) => {
  if (scheduledHourlyPrice === undefined) {
    return perHour(hourlyPrice);
  }
  const scheduled = translate('{price} from {date}', {
    price: perHour(scheduledHourlyPrice),
    date: formatDate(getScheduledPriceDate()),
  });
  return hourlyPrice ? `${perHour(hourlyPrice)}, ${scheduled}` : scheduled;
};

/** What the GPUs of the chosen flavor add to the bill of the VPC. */
export const GpuPriceNotice = ({
  offering,
}: Pick<CheckoutSummaryProps, 'offering'>) => {
  const { attributes } = useOrderFormData();
  const concealPrices = useConcealOrderFormPrices();
  const billing = useGpuBilling(offering);
  const gpus = getFlavorGpus(attributes?.flavor, billing).filter(
    (gpu) => gpu.hourlyPrice || gpu.scheduledHourlyPrice,
  );
  if (!gpus.length) {
    return null;
  }
  return (
    <div className="mb-4 text-sm">
      {gpus.map((gpu) => (
        <div
          key={gpu.type}
          className="flex flex-wrap justify-between gap-x-3 mb-1"
        >
          <span className="text-tertiary">
            {gpu.count} × {gpu.name}
          </span>
          {!concealPrices && (
            <span className="font-medium text-secondary">
              {getPriceText(gpu)}
            </span>
          )}
        </div>
      ))}
      <p className="mb-0 text-quaternary">
        {translate(
          'GPUs are charged by the hour while the virtual machine holds them, also when it is stopped.',
        )}
      </p>
    </div>
  );
};
