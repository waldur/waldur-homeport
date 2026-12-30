import { useQuery } from '@tanstack/react-query';
import React, { useMemo } from 'react';
import { Field, Form, useFormState } from 'react-final-form';
import { marketplaceResourcesSwitchPlan } from 'waldur-js-client';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { FormFooter } from '@/form';
import { ChoicesTable } from '@/form/ChoicesTable';
import { translate } from '@/i18n';
import {
  getPlanBillingMode,
  getPlanLimitPeriod,
} from '@/marketplace/details/plan/billingMode';
import { ModalDialog } from '@/modal/ModalDialog';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PermissionEnum } from '@/permissions/enums';
import { hasConsumerPermission } from '@/permissions/hasPermission';
import { useUser } from '@/workspace/hooks';

import {
  PlanSwitchModeExplanation,
  SecondMonthlyFeeNotice,
} from './PlanSwitchModeExplanation';
import {
  FetchedData,
  getBilledLimits,
  getMonthlyLimitsFee,
  loadData,
} from './utils';

/** Explains the billing consequence of the plan selected in the form. */
const SelectedPlanExplanation = (props: FetchedData) => {
  const { values } = useFormState();
  const plans = props.offering?.plans;
  const selectedPlan = useMemo(
    () => plans?.find((plan) => plan.uuid === values.plan?.uuid),
    [plans, values.plan?.uuid],
  );
  const targetMode = useMemo(
    () => getPlanBillingMode(props.offering, selectedPlan),
    [props.offering, selectedPlan],
  );
  const billedLimits = useMemo(
    () =>
      selectedPlan && targetMode === 'limit'
        ? getBilledLimits(props.offering, selectedPlan, props.resource.limits)
        : [],
    [props.offering, selectedPlan, targetMode, props.resource.limits],
  );
  if (!selectedPlan || !props.currentPlan || !props.offering) {
    return null;
  }
  const limits = props.resource.limits;
  return (
    <>
      <SecondMonthlyFeeNotice
        currentPlanName={props.currentPlan.name}
        targetPlanName={selectedPlan.name}
        currentFee={getMonthlyLimitsFee(
          props.offering,
          props.currentPlan,
          limits,
        )}
        targetFee={getMonthlyLimitsFee(props.offering, selectedPlan, limits)}
        concealPrices={props.shouldConcealPrices}
      />
      <PlanSwitchModeExplanation
        currentMode={props.currentMode}
        targetMode={targetMode}
        currentLimitPeriod={getPlanLimitPeriod(
          props.offering,
          props.currentPlan,
        )}
        targetLimitPeriod={getPlanLimitPeriod(props.offering, selectedPlan)}
        currentPlanName={props.currentPlan.name}
        targetPlanName={selectedPlan.name}
        billedLimits={billedLimits}
        billingPeriod={selectedPlan.unit}
        concealPrices={props.shouldConcealPrices}
      />
    </>
  );
};

interface ChangePlanDialogProps {
  resolve: {
    resource: {
      marketplace_resource_uuid: string;
    };
    refetch;
  };
}

const ChangePlanComponent = (props: FetchedData & { refetch? }) => {
  const user = useUser();

  const orderCanBeApproved = hasConsumerPermission(user, {
    permission: PermissionEnum.APPROVE_ORDER,
    customerId: props.resource.customer_uuid,
    projectId: props.resource.project_uuid,
  });

  const switchPlanMutation = useManagedMutation<any, any, any>({
    mutationFn: (data) =>
      marketplaceResourcesSwitchPlan({
        path: { uuid: props.resource.uuid },
        body: { plan: data.plan.url },
      }),
    successMessage: translate(
      'Resource plan change request has been submitted.',
    ),
    errorMessage: translate('Unable to submit plan change request.'),
    refetch: props.refetch,
  });

  return (
    <Form
      onSubmit={(values) =>
        switchPlanMutation.mutateAsync(values).catch(() => {
          /* error handled by useManagedMutation */
        })
      }
      initialValues={props.initialValues}
      render={({ handleSubmit }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Change resource plan')}
            subtitle={
              <ScopeSubtitle
                label={translate('Resource name')}
                name={props.resource.name}
              />
            }
            footer={
              <FormFooter
                submitLabel={
                  orderCanBeApproved
                    ? translate('Submit')
                    : translate('Request for a change')
                }
              />
            }
          >
            {props.resource.plan_name ? (
              <p>
                <strong>{translate('Current plan')}</strong>:{' '}
                {props.resource.plan_name}
              </p>
            ) : (
              <p>{translate('Resource does not have any plan.')}</p>
            )}
            {props.choices.length > 1 ? (
              <div>
                <strong>{translate('New plan')}</strong>
                <Field
                  name="plan"
                  component={(fieldProps) => (
                    <ChoicesTable
                      columns={props.columns}
                      choices={props.choices.filter(
                        (plan) => plan.archived === false,
                      )}
                      input={fieldProps.input}
                    />
                  )}
                />
                <SelectedPlanExplanation {...props} />
              </div>
            ) : (
              <p>{translate('There are no other plans available.')}</p>
            )}
          </ModalDialog>
        </form>
      )}
    />
  );
};

export const ChangePlanDialog: React.FC<ChangePlanDialogProps> = ({
  resolve: { resource, refetch },
}) => {
  const asyncState = useQuery({
    queryKey: ['ChangePlanDialog', resource.marketplace_resource_uuid],
    queryFn: () => loadData(resource.marketplace_resource_uuid),
  });
  return asyncState.data ? (
    <ChangePlanComponent {...asyncState.data} refetch={refetch} />
  ) : asyncState.isLoading ? (
    <ModalDialog title={translate('Change resource plan')}>
      <LoadingSpinner />
    </ModalDialog>
  ) : asyncState.error ? (
    <ModalDialog title={translate('Change resource plan')}>
      <h3>{translate('Unable to load data.')}</h3>
    </ModalDialog>
  ) : null;
};
