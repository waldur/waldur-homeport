import { useFormState } from 'react-final-form';

import { WarningTip } from 'waldur-ui';

import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { FieldError } from '@/form';
import { PriceTooltip } from '@/price/PriceTooltip';

/** `inline`: right after a title or the tabs, instead of at the far end. */
export const WarningTooltip = ({ inline }: { inline?: boolean }) => {
  const { submitErrors } = useFormState({
    subscription: { submitErrors: true },
  });
  const shouldConcealPrices = isFeatureVisible(
    MarketplaceFeatures.conceal_prices,
  );

  return (
    <>
      {submitErrors && 'plan_entries' in submitErrors && (
        <WarningTip
          label={<FieldError error={submitErrors.plan_entries} />}
          size={18}
          className="ms-1.5 mb-1"
          tooltipProps={{ autoWidth: true }}
        />
      )}
      {!shouldConcealPrices && (
        <div
          className={inline ? 'flex self-center' : 'ms-auto text-quaternary'}
        >
          <PriceTooltip size={inline ? 16 : 20} muted={inline} />
        </div>
      )}
    </>
  );
};
