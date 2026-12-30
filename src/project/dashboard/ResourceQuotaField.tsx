import { OfferingComponent } from 'waldur-js-client';

import { PercentProgress } from '@/core/PercentProgress';
import { getUsagePercentOfLimitComponent } from '@/marketplace/resources/details/QuotaCell';
import { getUsageVariant } from '@/marketplace/resources/details/quotaUsage';
import {
  formatQuotaUnits,
  getQuotaCellProps,
} from '@/marketplace/resources/details/ResourceComponentItem';

interface ResourceQuotaFieldProps {
  row;
  component?: OfferingComponent;
  progressBar?: boolean;
}

export const ResourceQuotaField = ({
  row,
  component,
  progressBar = false,
}: ResourceQuotaFieldProps) => {
  const quotaProps = getQuotaCellProps(component, row);
  const units = quotaProps.isInUse
    ? quotaProps.units
    : formatQuotaUnits(component?.measured_unit, quotaProps.isTotal);
  const percent = getUsagePercentOfLimitComponent(
    quotaProps.limit,
    quotaProps.usage,
  );
  return progressBar ? (
    <PercentProgress
      value={percent}
      variant={getUsageVariant(percent)}
      compact
    />
  ) : (
    <>
      {quotaProps.limit
        ? `${quotaProps.usage.toLocaleString()}/${quotaProps.limit.toLocaleString()}`
        : quotaProps.usage.toLocaleString()}
      {units && ` ${units}`}
    </>
  );
};
