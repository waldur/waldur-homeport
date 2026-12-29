import { ReactNode, useMemo } from 'react';
import { PropertyList } from 'waldur-ui';

import { mergePrepaidConstraints } from '../prepaidConstraints';
import { useComponentsDetailPrices } from '../prices';

import { ComponentRowTotal } from './ComponentRowTotal';
import { ControlRows } from './ControlRows';
import { FixedRows } from './FixedRows';
import { PrepaidDurationSelector } from './PrepaidDurationSelector';
import { PrepaidRows } from './PrepaidRows';
import { PlanDetailsTableProps } from './types';

export const OneTimeTab = ({
  oneTime,
  viewMode,
  concealBillingInfo = false,
  offering,
  startDateRow,
}: {
  oneTime: ReturnType<typeof useComponentsDetailPrices>['oneTime'];
  viewMode?: boolean;
  concealBillingInfo?: boolean;
  offering: PlanDetailsTableProps['offering'];
  startDateRow?: ReactNode;
}) => {
  const prepaidConstraints = useMemo(
    () => mergePrepaidConstraints(oneTime.prepaidRows),
    [oneTime.prepaidRows],
  );

  return (
    <section>
      <PropertyList>
        {/* One */}
        {oneTime.initialRows.length > 0 && (
          <FixedRows
            components={oneTime.initialRows}
            hidePrices={concealBillingInfo}
            activePriceIndex={0}
          />
        )}

        {oneTime.prepaidRows.length > 0 && (
          <PrepaidRows
            components={oneTime.prepaidRows}
            overageComponents={oneTime.overageRows}
            hidePrices={concealBillingInfo}
            viewMode={viewMode}
          />
        )}

        {/* Few */}
        {oneTime.switchRows.length > 0 && (
          <FixedRows
            components={oneTime.switchRows}
            hidePrices={concealBillingInfo}
            activePriceIndex={0}
          />
        )}

        {/* Limit */}
        {oneTime.totalLimitedRows.length > 0 && (
          <ControlRows
            components={oneTime.totalLimitedRows}
            hidePrices={concealBillingInfo}
            viewMode={viewMode}
            activePriceIndex={0}
            offering={offering}
          />
        )}

        {oneTime.prepaidRows.length > 0 && !viewMode && startDateRow}

        {oneTime.prepaidRows.length > 0 && !viewMode && (
          <PrepaidDurationSelector
            constraints={prepaidConstraints}
            components={oneTime.prepaidRows}
          />
        )}

        {!concealBillingInfo && (
          <ComponentRowTotal
            amount={oneTime.oneTimeTotal}
            isFloor={
              viewMode &&
              oneTime.totalLimitedRows.some(
                (component) => component.quantityUnknown,
              )
            }
          />
        )}
      </PropertyList>
    </section>
  );
};
