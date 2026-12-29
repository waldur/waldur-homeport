import { CheckIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Field, Form, useFormState } from 'react-final-form';
import {
  marketplaceOrdersApproveByProvider,
  marketplaceOrdersOfferingRetrieve,
  OrderDetails,
} from 'waldur-js-client';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from 'waldur-ui';

import { UI_STALE_TIME } from '@/core/constants';
import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { SubmitButton } from '@/form';
import { FormFieldError } from '@/form/FormFieldError';
import { translate } from '@/i18n';
import { getAllModelsOption } from '@/marketplace/common/modelSelection';
import { splitOptionErrors } from '@/marketplace/common/optionErrors';
import {
  buildOptionValidator,
  getComponentAndParams,
  OptionsForm,
} from '@/marketplace/common/OptionsForm';
import { OptionTransformPreview } from '@/marketplace/common/OptionTransformPreview';
import {
  getHiddenOptionKeys,
  omitHiddenOptionValues,
} from '@/marketplace/common/optionVisibility';
import { OptionValue } from '@/marketplace/resources/options/OptionValue';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import {
  TABLE_MARKETPLACE_ORDERS,
  TABLE_PENDING_PROVIDER_PUBLIC_ORDERS,
  TABLE_PENDING_PUBLIC_ORDERS,
  TABLE_PUBLIC_ORDERS,
} from '../list/constants';

import { OrderSummaryRows } from './OrderSummaryRows';

interface ApproveByProviderDialogProps {
  resolve: {
    order: OrderDetails;
    refetch?: () => void;
  };
}

/** Renders inline option row with submitted value and editable new value */
const OptionRow: FC<{
  optionKey: string;
  option: any;
  submittedValue: any;
  resourceOptions: any;
  hiddenKeys: ReadonlySet<string>;
  offeringUuid?: string;
  projectUuid?: string;
}> = ({
  optionKey,
  option,
  submittedValue,
  resourceOptions,
  hiddenKeys,
  offeringUuid,
  projectUuid,
}) => {
  const { values } = useFormState({ subscription: { values: true } });
  const { OptionField, params, withFormRules } = getComponentAndParams(
    option,
    optionKey,
    null,
    undefined,
    getAllModelsOption(resourceOptions),
    { offeringUuid, projectUuid },
  );
  const validateFn = buildOptionValidator(
    option,
    resourceOptions,
    values,
    params.validate,
    hiddenKeys,
    optionKey,
  );

  return (
    <TableRow>
      <TableCell>{option?.label || optionKey}</TableCell>
      <TableCell className="text-quaternary">
        <OptionValue option={option} value={submittedValue} />
      </TableCell>
      <TableCell>
        <div className={option?.type === 'integer' ? 'w-24' : undefined}>
          <Field
            name={`attributes.${optionKey}`}
            component={OptionField}
            {...params}
            // As in OptionsForm: some fields' own check is the only one.
            validate={
              params.validate && !withFormRules ? params.validate : validateFn
            }
          />
        </div>
        {!params.hideError && (
          <FormFieldError name={`attributes.${optionKey}`} />
        )}
        <OptionTransformPreview
          option={option}
          name={`attributes.${optionKey}`}
        />
      </TableCell>
    </TableRow>
  );
};

/**
 * Options hidden by a visible_if rule for the values the resource would have
 * once the order is approved. The order carries no live copy of the resource
 * options, but `old_options` is the snapshot taken when the order was created,
 * and no other option change can happen while it is pending.
 */
const getApprovalHiddenKeys = (
  resourceOptions: any,
  currentOptions: Record<string, any>,
  newValues: Record<string, any> | undefined,
) =>
  getHiddenOptionKeys(resourceOptions?.options, {
    ...currentOptions,
    ...newValues,
  });

const SubmittedOptionRows: FC<{
  resourceOptions: any;
  currentOptions: Record<string, any>;
  userSubmittedOptions: Record<string, any>;
  offeringUuid?: string;
  projectUuid?: string;
}> = ({
  resourceOptions,
  currentOptions,
  userSubmittedOptions,
  offeringUuid,
  projectUuid,
}) => {
  const { values } = useFormState({ subscription: { values: true } });
  const hiddenKeys = useMemo(
    () =>
      getApprovalHiddenKeys(
        resourceOptions,
        currentOptions,
        values?.attributes,
      ),
    [resourceOptions, currentOptions, values?.attributes],
  );
  return (
    <>
      {resourceOptions.order.map((key) => {
        const option = resourceOptions.options[key];
        const submittedValue = userSubmittedOptions[key];
        if (submittedValue === undefined || hiddenKeys.has(key)) return null;
        return (
          <OptionRow
            key={key}
            optionKey={key}
            option={option}
            submittedValue={submittedValue}
            resourceOptions={resourceOptions}
            hiddenKeys={hiddenKeys}
            offeringUuid={offeringUuid}
            projectUuid={projectUuid}
          />
        );
      })}
    </>
  );
};

export const ApproveByProviderDialog: FC<ApproveByProviderDialogProps> = ({
  resolve,
}) => {
  // Determine if this order type supports options update
  const orderAttributes = resolve.order.attributes as Record<string, any>;
  // A release change is an option change that holds only the release, which
  // is not the provider's to edit on approval.
  const isOptionsUpdateOrder =
    resolve.order.type === 'Create' ||
    (resolve.order.type === 'Update' &&
      resolve.order.order_subtype !== 'release_change' &&
      typeof orderAttributes?.new_options === 'object');

  // User-submitted options (from Update orders)
  const userSubmittedOptions =
    orderAttributes?.new_options || orderAttributes.options || {};
  const currentOptions = useMemo(
    () => orderAttributes?.old_options || {},
    [orderAttributes],
  );

  // Fetch offering to get resource_options (only if order supports options)
  const offeringQuery = useQuery({
    queryKey: ['order-offering-options', resolve.order.uuid],
    queryFn: () =>
      marketplaceOrdersOfferingRetrieve({
        path: { uuid: resolve.order.uuid },
      }).then((response) => response.data),
    staleTime: UI_STALE_TIME,
    enabled: isOptionsUpdateOrder,
  });

  const resourceOptions = offeringQuery.data?.resource_options;
  const hasOptions =
    isOptionsUpdateOrder && Boolean(resourceOptions?.order?.length);

  const approveOrderMutation = useManagedMutation<
    any,
    any,
    { attributes?: Record<string, any> }
  >({
    mutationFn: async (formData) => {
      const body: { attributes?: { new_options?: Record<string, any> } } = {};
      const newOptions = formData?.attributes
        ? omitHiddenOptionValues(
            resourceOptions?.options,
            formData.attributes,
            getApprovalHiddenKeys(
              resourceOptions,
              currentOptions,
              formData.attributes,
            ),
          )
        : undefined;
      if (newOptions && Object.keys(newOptions).length > 0) {
        body.attributes = { new_options: newOptions };
      }

      await marketplaceOrdersApproveByProvider({
        path: { uuid: resolve.order.uuid },
        body: Object.keys(body).length > 0 ? body : undefined,
      });
    },
    successMessage: translate('Order has been approved.'),
    errorMessage: translate('Unable to approve order.'),
    refetch: resolve.refetch,
    invalidateQueries: [
      { queryKey: ['table', TABLE_MARKETPLACE_ORDERS] },
      { queryKey: ['table', TABLE_PUBLIC_ORDERS] },
      { queryKey: ['table', TABLE_PENDING_PUBLIC_ORDERS] },
      { queryKey: ['table', TABLE_PENDING_PROVIDER_PUBLIC_ORDERS] },
      { queryKey: ['OrderDetails', resolve.order.uuid] },
    ],
  });

  const handleSubmit = async (formData: {
    attributes?: Record<string, any>;
  }) => {
    try {
      await approveOrderMutation.mutateAsync(formData);
    } catch (error) {
      // useManagedMutation shows the toast; also put an error about an
      // option (such as a value already used by another resource) next to
      // its field. Mastermind nests it under the `attributes` field.
      const body = getErrorBody(error);
      const { attributes } = splitOptionErrors(
        body?.attributes && typeof body.attributes === 'object'
          ? body.attributes
          : undefined,
        Object.keys(resourceOptions?.options || {}),
      );
      if (Object.keys(attributes).length > 0) {
        return { attributes };
      }
    }
  };

  const hasUserSubmittedOptions = Object.keys(userSubmittedOptions).length > 0;

  return (
    <Form
      onSubmit={handleSubmit}
      initialValues={
        hasUserSubmittedOptions ? { attributes: userSubmittedOptions } : {}
      }
    >
      {({ handleSubmit, submitting }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Approve order')}
            iconNode={<CheckIcon weight="bold" />}
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  disabled={offeringQuery.isLoading || !!offeringQuery.error}
                  submitting={submitting || approveOrderMutation.isPending}
                  label={translate('Approve')}
                />
              </>
            }
          >
            <OrderSummaryRows order={resolve.order} />
            {offeringQuery.isLoading ? (
              <LoadingSpinner />
            ) : offeringQuery.error ? (
              <LoadingErred loadData={offeringQuery.refetch} className="mb-3" />
            ) : hasOptions ? (
              <>
                {hasUserSubmittedOptions ? (
                  // Rounding lives on the outer box so its `overflow-hidden`
                  // cannot override Table's horizontal scroll.
                  <div className="border border-secondary rounded-lg overflow-hidden">
                    <Table density="compact" className="mb-0 align-middle">
                      <TableHeader>
                        <TableRow>
                          <TableHead>{translate('Option')}</TableHead>
                          <TableHead>{translate('Submitted value')}</TableHead>
                          {/* Shrink to the field it holds instead of taking
                              the table's remaining width. */}
                          <TableHead className="w-[1%]">
                            {translate('New value')}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <SubmittedOptionRows
                          resourceOptions={resourceOptions}
                          currentOptions={currentOptions}
                          userSubmittedOptions={userSubmittedOptions}
                          offeringUuid={offeringQuery.data?.uuid}
                          projectUuid={resolve.order.project_uuid}
                        />
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <OptionsForm
                    options={resourceOptions}
                    offeringUuid={offeringQuery.data?.uuid}
                    projectUuid={resolve.order.project_uuid}
                    customer={{ uuid: resolve.order.customer_uuid } as any}
                    providerSide
                    allModelsOption={getAllModelsOption(resourceOptions)}
                  />
                )}
              </>
            ) : (
              <p>{translate('Are you sure you want to approve this order?')}</p>
            )}
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
