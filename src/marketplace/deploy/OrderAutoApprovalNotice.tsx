import {
  CheckCircleIcon,
  ClockCounterClockwiseIcon,
} from '@phosphor-icons/react';
import { FC } from 'react';
import { PublicOfferingDetails } from 'waldur-js-client';

import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import { getEffectiveComponents } from '@/marketplace/details/plan/effectiveComponents';
import { useEffectiveAutoApprovalRule } from '@/marketplace/order-auto-approval/useEffectiveAutoApprovalRule';

import { useOrderFormData } from './selectors';

interface OrderAutoApprovalNoticeProps {
  offering: Pick<PublicOfferingDetails, 'type' | 'components'>;
  monthlyCost: number;
}

export const OrderAutoApprovalNotice: FC<OrderAutoApprovalNoticeProps> = ({
  offering,
  monthlyCost,
}) => {
  const { project, customer, plan } = useOrderFormData();
  // The project's rule or, for a project without one, its organization's.
  const { rule, scope } = useEffectiveAutoApprovalRule(
    project?.uuid,
    customer?.uuid,
  );

  if (!rule) return null;

  // Resolve through the selected plan: a limit plan on an offering that also
  // has a usage plan is still eligible for auto-approval.
  const hasUsageComponent = getEffectiveComponents(offering, plan).some(
    (c) => c?.billing_type === 'usage',
  );
  const limit = parseFloat(rule.monthly_cost_limit);
  const willAutoApprove = !hasUsageComponent && monthlyCost <= limit;

  const limitLabel = defaultCurrency(limit);
  const monthlyLabel = defaultCurrency(monthlyCost);
  const isOrganizationRule = scope === 'customer';

  return willAutoApprove ? (
    <div className="flex items-start gap-1.5 mt-3 mb-3 text-success text-xs">
      <CheckCircleIcon size={16} weight="fill" className="shrink-0 mt-1" />
      <span>
        <span>{translate('Order will be auto-approved')}</span>
        <br />
        {isOrganizationRule
          ? translate(
              'Estimated monthly cost ({monthly}) is at or below the organization limit ({limit}).',
              { monthly: monthlyLabel, limit: limitLabel },
            )
          : translate(
              'Estimated monthly cost ({monthly}) is at or below the project limit ({limit}).',
              { monthly: monthlyLabel, limit: limitLabel },
            )}
      </span>
    </div>
  ) : (
    <div className="flex items-start gap-1.5 mt-3 mb-3 text-quaternary text-xs">
      <ClockCounterClockwiseIcon
        size={16}
        weight="bold"
        className="shrink-0 mt-1"
      />
      <span>
        <span>{translate('Order will need consumer approval')}</span>
        <br />
        {hasUsageComponent
          ? isOrganizationRule
            ? translate(
                'This offering has usage-based components, which makes its cost unpredictable. The organization auto-approval rule does not apply (limit: {limit}).',
                { limit: limitLabel },
              )
            : translate(
                'This offering has usage-based components, which makes its cost unpredictable. The project auto-approval rule does not apply (limit: {limit}).',
                { limit: limitLabel },
              )
          : isOrganizationRule
            ? translate(
                'Estimated monthly cost ({monthly}) exceeds the organization auto-approval limit ({limit}).',
                { monthly: monthlyLabel, limit: limitLabel },
              )
            : translate(
                'Estimated monthly cost ({monthly}) exceeds the project auto-approval limit ({limit}).',
                { monthly: monthlyLabel, limit: limitLabel },
              )}
      </span>
    </div>
  );
};
