import { LinkButton, PropertyItem } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import {
  getOfferingPlanLimitPeriod,
  getResourceBillingMode,
} from '@/marketplace/details/plan/billingMode';
import { PlanBillingModeBadge } from '@/marketplace/details/plan/PlanBillingModeBadge';
import { useModal } from '@/modal/actions';

const PlanDetailsDialog = lazyComponent(() =>
  import('@/marketplace/details/plan/PlanDetailsDialog').then((module) => ({
    default: module.PlanDetailsDialog,
  })),
);

export const PlanDetailsField = ({
  resource,
  offering,
}: {
  resource;
  /** The resource's offering, to name the period a limit plan bills for. */
  offering?: Parameters<typeof getOfferingPlanLimitPeriod>[0];
}) => {
  const { openDialog } = useModal();
  return resource.plan_name ? (
    <PropertyItem
      label={translate('Plan')}
      value={
        <>
          {resource.plan_name}{' '}
          <PlanBillingModeBadge
            mode={getResourceBillingMode(resource)}
            limitPeriod={getOfferingPlanLimitPeriod(
              offering,
              resource.plan_uuid,
            )}
            className="me-1"
          />
          <LinkButton
            variant="subtle"
            onClick={() =>
              openDialog(PlanDetailsDialog, {
                resolve: { resourceId: resource.uuid },
                size: 'lg',
              })
            }
          >
            [{translate('Show plan')}]
          </LinkButton>
        </>
      }
    />
  ) : null;
};
