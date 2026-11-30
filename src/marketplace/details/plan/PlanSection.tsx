import {
  OrderDetails,
  ProviderOfferingDetails as Offering,
} from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { Panel } from '@/core/Panel';
import { translate } from '@/i18n';
import { useShouldConcealPrices } from '@/marketplace/common/useShouldConcealPrices';
import {
  getOfferingPlanLimitPeriod,
  PlanBilling,
  PlanLimitPeriod,
  toPlanBilling,
} from '@/marketplace/details/plan/billingMode';
import { PlanBillingModeBadge } from '@/marketplace/details/plan/PlanBillingModeBadge';
import { PlanDescriptionButton } from '@/marketplace/details/plan/PlanDescriptionButton';
import {
  ComponentsSection,
  useGroupedComponents,
} from '@/marketplace/orders/details/type-based/ComponentsSection';
import { NoResult } from '@/navigation/header/search/NoResult';

import { useOrderPrices } from './utils';

interface PlanDetailsProps {
  order: OrderDetails;
  offering: Offering;
}

const PlanCard = ({
  title,
  planName,
  planDescription,
  planBillingMode,
  planLimitPeriod,
  concealBillingInfo,
  ...pricesProps
}: {
  title: string;
  planName: string;
  planDescription?: string;
  planBillingMode?: PlanBilling | null;
  planLimitPeriod?: PlanLimitPeriod;
  concealBillingInfo?: boolean;
  offering: Offering;
  order?: OrderDetails;
  viewMode?: boolean;
  type?: string;
}) => {
  const prices = useOrderPrices(pricesProps);
  const {
    usageRows,
    initialRows,
    prepaidRows,
    switchRows,
    totalLimitedRows,
    hasPeriodicRows,
    periodicComponents,
  } = useGroupedComponents(prices.components);

  const renderValue = (value) => (value ? value : <>&mdash;</>);

  return (
    <Panel title={title} cardBordered>
      <PropertyList variant="summary" termWidth="md">
        <PropertyItem
          label={translate('Name')}
          value={
            <span className="inline-flex items-center gap-1.5">
              {renderValue(planName)}
              <PlanBillingModeBadge
                mode={planBillingMode}
                limitPeriod={planLimitPeriod}
              />
            </span>
          }
        />
        {planDescription && (
          <PropertyItem
            label={translate('Description')}
            value={
              <PlanDescriptionButton planDescription={planDescription} asLink />
            }
          />
        )}
      </PropertyList>

      {hasPeriodicRows && (
        <ComponentsSection
          title={translate('Periodic cost components')}
          components={periodicComponents}
          showQuantity
          hidePrices={concealBillingInfo}
        />
      )}

      {usageRows.length > 0 && (
        <ComponentsSection
          title={
            hasPeriodicRows
              ? translate(
                  'Additionally service provider can charge for usage of the following components',
                )
              : translate(
                  'Service provider can charge for usage of the following components',
                )
          }
          components={usageRows}
          hidePrices={concealBillingInfo}
        />
      )}

      {totalLimitedRows.length > 0 && (
        <ComponentsSection
          title={translate(
            'Fee applied according to the maximum value reported by service provider over the whole active state of resource.',
          )}
          components={totalLimitedRows}
          showQuantity
          hidePrices={concealBillingInfo}
        />
      )}

      {initialRows.length > 0 && (
        <ComponentsSection
          title={translate('A one-time fee applied on activation.')}
          components={initialRows}
          hidePrices={concealBillingInfo}
        />
      )}

      {prepaidRows.length > 0 && (
        <ComponentsSection
          title={translate(
            'Prepaid fee applied on activation based on ordered quantity and duration.',
          )}
          components={prepaidRows}
          showQuantity
          hidePrices={concealBillingInfo}
        />
      )}

      {switchRows.length > 0 && (
        <ComponentsSection
          title={translate('Fee applied each time this plan is activated.')}
          components={switchRows}
          hidePrices={concealBillingInfo}
        />
      )}
    </Panel>
  );
};

export const PlanSection = (props: PlanDetailsProps) => {
  const shouldConcealPrices = useShouldConcealPrices(
    props.order.project_uuid,
    props.order.customer_uuid,
  );
  const { plan_name, plan_description, old_plan_name } = props.order;

  if (!plan_name) {
    return (
      <Panel title={translate('Plan')} cardBordered>
        <NoResult
          title={translate('No plans found for this order')}
          buttonTitle={null}
          message={null}
          noAction
        />
      </Panel>
    );
  }

  const isRenewal =
    props.order.type === 'Update' &&
    (props.order.attributes as any)?.action === 'renew';
  const isPlanChange =
    props.order.type === 'Update' && !isRenewal && old_plan_name;

  return (
    <>
      {isPlanChange ? (
        <>
          <PlanCard
            title={translate('Old plan')}
            planName={old_plan_name}
            planDescription={
              props.offering.plans?.find(
                (plan) => plan.uuid === props.order.old_plan_uuid,
              )?.description
            }
            planBillingMode={toPlanBilling(props.order.old_plan_billing_mode)}
            planLimitPeriod={getOfferingPlanLimitPeriod(
              props.offering,
              props.order.old_plan_uuid,
            )}
            order={props.order}
            offering={props.offering}
            viewMode
            type="old"
            concealBillingInfo={shouldConcealPrices}
          />
          <hr />
          <PlanCard
            title={translate('New plan')}
            planName={plan_name}
            planDescription={plan_description}
            planBillingMode={toPlanBilling(props.order.new_plan_billing_mode)}
            planLimitPeriod={getOfferingPlanLimitPeriod(
              props.offering,
              props.order.plan_uuid,
            )}
            order={props.order}
            offering={props.offering}
            viewMode
            type="new"
            concealBillingInfo={shouldConcealPrices}
          />
        </>
      ) : (
        <PlanCard
          title={translate('Plan')}
          planName={plan_name}
          planDescription={plan_description}
          order={props.order}
          offering={props.offering}
          viewMode
          type="new"
          concealBillingInfo={shouldConcealPrices}
        />
      )}
    </>
  );
};
