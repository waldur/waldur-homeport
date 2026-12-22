import { FC } from 'react';
import { NumberGroup } from 'waldur-form';
import { formatUsageValue, translate } from 'waldur-i18n-runtime';

import { componentLabel, componentUnit } from '../requestedLines';

import { RecommendableComponent } from './recommendedAmounts';

/**
 * What the offering's team recommends of each requested component, with the
 * requested amount by each input.
 */
export const RecommendedAmountsFields: FC<{
  components: RecommendableComponent[];
}> = ({ components }) => (
  <>
    <div className="font-medium mb-2.5">{translate('Recommended amounts')}</div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 mb-5.5">
      {components.map(({ component, requested }) => {
        const unit = componentUnit(component);
        return (
          <NumberGroup
            key={component.type}
            name={`recommended_limits.${component.type}`}
            label={componentLabel(component)}
            unit={unit}
            min={0}
            step={10 ** -(component.limit_decimal_places ?? 0)}
            description={translate('Requested: {amount}', {
              amount: [formatUsageValue(requested), unit]
                .filter(Boolean)
                .join(' '),
            })}
          />
        );
      })}
    </div>
  </>
);
