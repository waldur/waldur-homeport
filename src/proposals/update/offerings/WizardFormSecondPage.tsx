import { useQuery } from '@tanstack/react-query';
import { FunctionComponent, useMemo } from 'react';
import { useFormState } from 'react-final-form';
import { marketplacePublicOfferingsRetrieve } from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';
import { WizardForm, WizardFormStepProps } from 'waldur-wizard';

import { UI_STALE_TIME } from '@/core/constants';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { PlanDescriptionButton } from '@/marketplace/details/plan/PlanDescriptionButton';
import { PlanSelectField } from '@/marketplace/details/plan/PlanSelectField';

export const WizardFormSecondPage: FunctionComponent<WizardFormStepProps> = (
  props,
) => {
  const { values } = useFormState({
    subscription: { values: true },
  });

  const { offering } = values;
  const queryData = useQuery({
    queryKey: ['offering', offering?.uuid],

    queryFn: () =>
      marketplacePublicOfferingsRetrieve({
        path: { uuid: offering.uuid },
      }).then((response) => response.data),

    staleTime: UI_STALE_TIME,
  });

  const plans = useMemo(
    () =>
      queryData.data?.plans
        ? queryData.data.plans.filter((plan) => plan.archived === false)
        : [],
    [queryData.data],
  );
  // A call offering without a plan cannot be requested by applicants.
  const noPlans = queryData.isSuccess && plans.length === 0;
  return (
    <WizardForm
      {...props}
      submitDisabled={noPlans}
      submitTooltip={
        noPlans ? translate('The offering has no active plans.') : undefined
      }
    >
      {queryData.isLoading ? (
        <LoadingSpinner />
      ) : queryData.isError ? (
        <LoadingErred loadData={queryData.refetch} />
      ) : (
        <div>
          <p>
            <strong>{translate('Offering')}: </strong>
            {queryData.data.category_title} / {queryData.data.name}
          </p>
          {noPlans ? (
            <AlertItem
              variant="error"
              title={translate(
                'This offering has no active plans, so it cannot be added to the call. Ask the service provider to add a plan first.',
              )}
            />
          ) : (
            <>
              <div className="flex gap-5 pb-5 border-b border-b-secondary mb-5.5">
                <div className="grow">
                  <PlanSelectField plans={plans} offering={queryData.data} />
                </div>
                <PlanDescriptionButton />
              </div>
              <p className="text-quaternary mb-0">
                {translate(
                  'What a proposal may request of each component is set on the offering, on the Resources tab, once it is added.',
                )}
              </p>
            </>
          )}
        </div>
      )}
    </WizardForm>
  );
};
