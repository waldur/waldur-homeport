import { FC, useMemo } from 'react';
import { useFormState } from 'react-final-form';

import { Table, TableBody, TableHead, TableHeader, TableRow } from 'waldur-ui';

import { translate } from '@/i18n';
import { getBillingPeriods } from '@/marketplace/common/utils';

import {
  FetchedData,
  formatMonths,
  getRemainingCalendarMonths,
} from '../change-limits/utils';

import { ComponentRow } from './ComponentRow';
import { ComponentTotalRow } from './ComponentTotalRow';
import { ReallocateFormData } from './types';
import { calculateFreedCapacity } from './utils';

interface ChangeResourceLimitsTabProps {
  context: {
    asyncState: {
      value: FetchedData;
    };
  };
}

export const ChangeResourceLimitsTab: FC<ChangeResourceLimitsTabProps> = ({
  context,
}) => {
  const { values } = useFormState<ReallocateFormData>();
  const newLimits = values.limits;

  const {
    resource,
    offering,
    plan,
    limits: currentLimits,
    usages,
    offeringLimits,
  } = context.asyncState.value;

  const components = useMemo(() => {
    if (!offering || !plan) return [];

    const limitComponents =
      offering.components?.filter((c) => c.billing_type === 'limit') || [];

    return limitComponents.map((component) => {
      const currentLimit = currentLimits[component.type] || 0;
      const newLimit = newLimits?.[component.type] ?? currentLimit;
      const changedLimit = newLimit - currentLimit;
      const usage = usages[component.type] || 0;

      return {
        type: component.type,
        name: component.name,
        measured_unit: component.measured_unit,
        is_boolean: component.is_boolean,
        usage,
        limit: currentLimit,
        changedLimit,
      };
    });
  }, [offering, plan, currentLimits, newLimits, usages]);

  const { periodLabels, secondaryMultiplier } = useMemo(() => {
    if (!plan)
      return {
        periodLabels: [
          translate('Price per month'),
          translate('Price per year'),
        ],
        secondaryMultiplier: 12,
      };
    let { periods } = getBillingPeriods(plan.unit);
    let mult = 12;
    const hasPrepaid = offering?.components?.some((c) => c.is_prepaid);
    if (hasPrepaid && resource?.end_date && plan.unit === 'month') {
      mult = getRemainingCalendarMonths(resource.end_date);
      periods = [
        periods[0],
        mult > 0
          ? translate('Price for remaining {count} months', {
              count: formatMonths(mult),
            })
          : translate('Prepaid period expired'),
      ];
    }
    return { periodLabels: periods.slice(0, 2), secondaryMultiplier: mult };
  }, [plan, offering, resource]);

  const freedCapacity = useMemo(() => {
    if (!newLimits) return {};
    return calculateFreedCapacity(currentLimits, newLimits);
  }, [currentLimits, newLimits]);

  const freedCapacitySummary = Object.entries(freedCapacity)
    .map(([type, amount]) => {
      const component = components.find((c) => c.type === type);
      return component ? `${component.name}: ${amount}` : null;
    })
    .filter(Boolean)
    .join(' | ');

  return (
    <div>
      <p className="mb-3">
        <strong>{translate('Total freed')}</strong>{' '}
        {freedCapacitySummary && ` - ${freedCapacitySummary}`}
      </p>
      <Table className="align-middle">
        <TableHeader>
          <TableRow>
            <TableHead>{translate('Component')}</TableHead>
            <TableHead>{translate('Current limit')}</TableHead>
            <TableHead>{translate('New limit')}</TableHead>
            <TableHead>{translate('Change')}</TableHead>
            <TableHead>{periodLabels[0]}</TableHead>
            <TableHead>{periodLabels[1]}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {components.map((component, index) => (
            <ComponentRow
              key={index}
              component={component}
              limits={offeringLimits[component.type]}
              offeringLimits={offeringLimits}
              plan={plan}
              secondaryMultiplier={secondaryMultiplier}
            />
          ))}
          <ComponentTotalRow
            components={components}
            plan={plan}
            secondaryMultiplier={secondaryMultiplier}
          />
        </TableBody>
      </Table>
    </div>
  );
};
