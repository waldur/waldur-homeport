import { FORM_ERROR } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { FC, useCallback, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  marketplaceOfferingEstimatedCostPoliciesCreate,
  marketplaceOfferingUsagePoliciesCreate,
  PolicyPeriodEnum,
  ProviderOfferingDetails as Offering,
} from 'waldur-js-client';

import { requiredArray } from '@/core/validators';
import { policyPeriodOptions } from '@/customer/cost-policies/utils';
import { SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useNotify } from '@/store/notify';

import { PolicyCreateForm } from './PolicyCreateForm';
import {
  OfferingCostPolicyFormData,
  OfferingPolicyType,
  OfferingUsagePolicyFormData,
} from './types';

interface PolicyCreateDialogProps {
  type: OfferingPolicyType;
  offering: Offering;
  refetch(): void;
  initialValues?: Partial<
    OfferingCostPolicyFormData | OfferingUsagePolicyFormData
  >;
}

/**
 * A policy is for all organizations or for some groups. Checked here and not
 * on the groups field, which is not there while the groups are loading or
 * when they could not be loaded.
 */
const validate = (
  values: Partial<OfferingCostPolicyFormData | OfferingUsagePolicyFormData>,
) =>
  values.apply_to_all
    ? {}
    : { organization_groups: requiredArray(values.organization_groups) };

export const PolicyCreateDialog: FC<PolicyCreateDialogProps> = ({
  type,
  offering,
  refetch,
  initialValues: initialValuesProp,
}) => {
  const { showErrorResponse } = useNotify();
  const { closeDialog } = useModal();

  const onSubmit = useCallback(
    async (
      formData: OfferingCostPolicyFormData | OfferingUsagePolicyFormData,
    ) => {
      // The backend takes one or the other. Groups picked before the switch was
      // turned on are still in the form.
      const body = formData.apply_to_all
        ? { ...formData, organization_groups: [] }
        : formData;
      try {
        if (type === 'cost') {
          await marketplaceOfferingEstimatedCostPoliciesCreate({
            body: body as OfferingCostPolicyFormData,
          });
        } else {
          await marketplaceOfferingUsagePoliciesCreate({
            body: body as OfferingUsagePolicyFormData,
          });
        }
        closeDialog();
        refetch();
      } catch (e) {
        showErrorResponse(e, translate('Unable to create policy.'));
        if (e.response && e.response.status === 400) {
          return {
            ...e.response.data,
            [FORM_ERROR]:
              e.response.data?.non_field_errors?.[0] || e.response.data?.detail,
          };
        }
        return { [FORM_ERROR]: translate('Unable to create policy.') };
      }
    },
    [type, refetch, closeDialog, showErrorResponse],
  );

  const initialValues = useMemo(
    () =>
      initialValuesProp || {
        scope: offering.url,
        period: policyPeriodOptions.oneMonth.value as PolicyPeriodEnum,
        ...(type === 'usage' ? { component_limits_set: [] } : {}),
      },
    [initialValuesProp, offering, type],
  );

  return (
    <Form
      onSubmit={onSubmit}
      validate={validate}
      initialValues={initialValues}
      mutators={{ ...arrayMutators }}
      render={({
        handleSubmit,
        submitting,
        invalid,
        submitError,
        pristine,
      }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              type === 'usage'
                ? translate('New usage policy')
                : translate('New cost policy')
            }
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  disabled={invalid || pristine}
                  submitting={submitting}
                  label={translate('Create')}
                  variant="primary"
                />
              </>
            }
          >
            <PolicyCreateForm
              type={type}
              offering={offering}
              submitting={submitting}
              submitError={submitError}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
