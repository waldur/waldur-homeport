import { useQuery } from '@tanstack/react-query';
import { FC, useEffect, useMemo } from 'react';
import { useForm, useFormState } from 'react-final-form';
import { Resource } from 'waldur-js-client';

import {
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from 'waldur-ui';
import { WizardModal, WizardStepProps } from 'waldur-wizard';

import { UI_STALE_TIME } from '@/core/constants';
import { defaultCurrency } from '@/core/formatCurrency';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { filterOfferingComponents } from '@/marketplace/common/registry';

import { getMarketplaceResourceUuid } from '../actions/utils';
import { ChangeLimitsComponent } from '../change-limits/ChangeLimitsComponent';
import { getLimitChangeData, loadData } from '../change-limits/utils';

import { RenewAllocationFormData } from './types';

interface OwnProps extends WizardStepProps {
  data: { resources: Array<Resource & { marketplace_resource_uuid }> };
}

const getUuid = (resource) => getMarketplaceResourceUuid(resource);

// Component to display one-time component pricing when no limit components exist
const OneTimeComponentsSummary: FC<{
  data: Awaited<ReturnType<typeof loadData>>;
}> = ({ data }) => {
  const { offering, plan } = data;
  const shouldConcealPrices =
    isFeatureVisible(MarketplaceFeatures.conceal_prices) ||
    data.concealBillingInfo;

  // Get one-time components from the offering
  const oneTimeComponents = useMemo(() => {
    const components = filterOfferingComponents(offering);
    return components.filter(
      (c) => c.billing_type === 'one' || c.billing_type === 'few',
    );
  }, [offering]);

  if (oneTimeComponents.length === 0) {
    return (
      <div className="text-quaternary">
        {translate(
          'This offering has no adjustable limits. Continue to extend the allocation period.',
        )}
      </div>
    );
  }

  return (
    <div>
      {plan ? (
        <p>
          <strong>{translate('Current plan')}</strong>: {plan.name}
        </p>
      ) : (
        <p>{translate('Resource does not have any plan.')}</p>
      )}
      <Card variant="table" bordered>
        <CardContent className="p-0">
          <Table className="align-middle mb-0">
            <TableHeader>
              <TableRow>
                <TableHead>{translate('Component')}</TableHead>
                <TableHead>{translate('Type')}</TableHead>
                {!shouldConcealPrices && (
                  <TableHead className="text-end">
                    {translate('Unit price')}
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {oneTimeComponents.map((component) => {
                const price = plan?.prices?.[component.type] || 0;
                return (
                  <TableRow key={component.type}>
                    <TableCell>
                      <strong>{component.name}</strong>
                      {component.description && (
                        <div className="text-quaternary small">
                          {component.description}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {component.is_prepaid
                        ? translate('Prepaid (per month)')
                        : translate('One-time')}
                    </TableCell>
                    {!shouldConcealPrices && (
                      <TableCell className="text-end">
                        {defaultCurrency(price)}
                        {component.measured_unit &&
                          ` / ${component.measured_unit}`}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className="text-quaternary mt-2.5">
        {translate(
          'The renewal cost will be calculated based on the extension period selected in the next step.',
        )}
      </p>
    </div>
  );
};

const UpdateLimitsTable: FC<{
  resource: OwnProps['data']['resources'][0];
}> = (props) => {
  const resource = props.resource;
  const form = useForm();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['ChangeLimitsData', getUuid(resource)],
    queryFn: () => loadData(getUuid(resource)),
    refetchOnWindowFocus: false,
    staleTime: UI_STALE_TIME,
  });

  // Check if offering has any limit-type components
  const hasLimitComponents = useMemo(() => {
    if (!data?.offering) return true; // Assume yes while loading
    const components = filterOfferingComponents(data.offering);
    return components.some((c) => c.billing_type === 'limit' || c.is_prepaid);
  }, [data?.offering]);

  // Sync parsed limits (e.g., MB→GB) to form when data loads
  useEffect(() => {
    if (data?.limits) {
      form.change(`${getUuid(resource)}.limits`, data.limits);
    }
  }, [data?.limits, form, resource]);

  const { values } = useFormState<RenewAllocationFormData>();

  const tableData = useMemo(() => {
    if (data) {
      const newLimits = values[getUuid(resource)]?.limits || data.limits;
      const { offering, plan, usages, limits: currentLimits } = data;
      return getLimitChangeData(
        plan,
        offering,
        newLimits,
        currentLimits,
        usages,
        true,
        data.concealBillingInfo,
        data.resource.end_date,
      );
    }
    const shouldConcealPrices = isFeatureVisible(
      MarketplaceFeatures.conceal_prices,
    );
    return {
      components: [],
      periodTotals: [],
      orderCanBeApproved: true,
      offering: null,
      shouldConcealPrices,
    };
  }, [data, values]);

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (error) {
    return <LoadingErred loadData={refetch} />;
  }

  // Show one-time components summary if no limit components exist
  if (!hasLimitComponents) {
    return <OneTimeComponentsSummary data={data} />;
  }

  return (
    <ChangeLimitsComponent
      data={data}
      orderCanBeApproved={tableData.orderCanBeApproved}
      parentName={getUuid(resource)}
      // The renewal's own breakdown prices the change with its extension.
      quotePrepaidChange={false}
    />
  );
};

export const Step1UpdateLimits: FC<OwnProps> = (props) => {
  const resources = props.data.resources;
  const isMulti = resources?.length > 1;

  return (
    <WizardModal {...props}>
      {isMulti ? (
        <Tabs
          mount="active"
          defaultValue={resources[0] ? getUuid(resources[0]) : undefined}
        >
          <TabsList className="mb-3">
            {resources.map((resource) => (
              <TabsTrigger key={resource.uuid} value={getUuid(resource)}>
                {resource.name}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="tab-content">
            {resources.map((resource) => (
              <TabsContent key={resource.uuid} value={getUuid(resource)}>
                <UpdateLimitsTable resource={resource} />
              </TabsContent>
            ))}
          </div>
        </Tabs>
      ) : (
        <UpdateLimitsTable resource={resources[0]} />
      )}
    </WizardModal>
  );
};
