import { FunctionComponent } from 'react';
import { useFormState } from 'react-final-form';

import { WizardForm, WizardFormStepProps } from 'waldur-wizard';

import { translate } from '@/i18n';
import { getAllModelsOption } from '@/marketplace/common/modelSelection';
import { OptionsForm } from '@/marketplace/common/OptionsForm';
import { getOfferingForOrderForm } from '@/marketplace/releases/utils';
import { PREPAID_DURATION_MONTHS } from '@/proposals/prepaidDuration';
import { PurchaseOrderFields } from '@/proposals/PurchaseOrderFields';
import { getPurchaseOrderRequirement } from '@/proposals/purchaseOrderRequirement';
import { computeRequestedCost } from '@/proposals/requestedResourceCost';
import {
  pricesConcealed,
  RequestedResourceCostLabel,
} from '@/proposals/RequestedResourceCostLabel';

export const ResourceRequestWizardFormThirdPage: FunctionComponent<
  WizardFormStepProps
> = (props) => {
  const { values } = useFormState({
    subscription: { values: true },
  });
  const { mainOffering, offering, plan, limits, attributes } = values;
  // Without the release option while the offering publishes no releases,
  // as in the order form.
  const _offering = getOfferingForOrderForm(mainOffering || offering);

  const { showPurchaseOrder, isRequired } = getPurchaseOrderRequirement(
    offering,
    mainOffering,
  );
  // Shown next to the purchase order on purpose: a PO authorises a sum, so the
  // sum belongs beside it.
  // The configure step stores the chosen length here; without it this estimate
  // would disagree with the total shown on that step. The end date is what
  // requests saved before the switch carry instead.
  const cost = computeRequestedCost(
    plan,
    limits,
    _offering,
    attributes?.[PREPAID_DURATION_MONTHS],
    attributes?.end_date,
  );

  return (
    <WizardForm {...props}>
      {_offering?.options ? (
        <OptionsForm
          options={_offering.options}
          offeringUuid={_offering.uuid}
          allModelsOption={getAllModelsOption(_offering.resource_options)}
          orderForm
          referenceInputs={false}
        />
      ) : null}
      {cost.known && !pricesConcealed() ? (
        <div className="flex justify-between items-baseline border-t border-t-secondary pt-3 mt-3">
          <span className="font-medium">{translate('Estimated cost')}</span>
          <span className="text-base">
            <RequestedResourceCostLabel cost={cost} />
          </span>
        </div>
      ) : null}
      {/* A purchase order authorises what the applicant asked to spend; the
          award does not collect another one. */}
      {showPurchaseOrder && !props.data?.award ? (
        <PurchaseOrderFields
          isRequired={isRequired}
          existingAttachment={props.data?.existingAttachment}
        />
      ) : null}
    </WizardForm>
  );
};
