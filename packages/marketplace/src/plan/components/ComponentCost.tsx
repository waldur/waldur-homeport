import { translate } from 'waldur-i18n-runtime';

import { useFormatPlanPrice } from '../planCurrency';
import { Component } from '../types';

export const ComponentCost = ({ component }: { component: Component }) => {
  const formatPrice = useFormatPlanPrice();
  return (
    <>
      {translate('Cost: {cost}', {
        cost: component.measured_unit
          ? translate('{price} per {unit}', {
              price: formatPrice(component.price),
              unit: component.measured_unit,
            })
          : formatPrice(component.price),
      })}
      {component.discountApplied && component.discountPercent ? (
        <span className="ms-1.5 text-success">
          {'− '}
          {translate('{percent}% volume discount', {
            percent: component.discountPercent,
          })}
        </span>
      ) : component.discountDeferred ? (
        <span className="ms-1.5 text-quaternary">
          {translate('Volume discount applied on your invoice')}
        </span>
      ) : null}
    </>
  );
};
