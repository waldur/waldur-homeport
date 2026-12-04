import { PencilSimpleIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  marketplaceResourcesOfferingRetrieve,
  marketplaceResourcesUpdateOptions,
  Resource,
} from 'waldur-js-client';

import { UI_STALE_TIME } from '@/core/constants';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { getAllModelsOption } from '@/marketplace/common/modelSelection';
import { OptionsForm } from '@/marketplace/common/OptionsForm';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

interface MultiEditOptionsDialogOwnProps {
  resolve: {
    rows: Resource[];
    refetch?(): void;
  };
}

export const MultiEditOptionsDialog: FC<MultiEditOptionsDialogOwnProps> = ({
  resolve,
}) => {
  // react-final-form compares `initialValues` with shallowEqual and
  // re-initializes the form whenever the reference changes. An inline object
  // literal changes on every render of this dialog, which discards values the
  // fields have already written (`keepDirtyOnReinitialize` is off).
  const initialValues = useMemo(
    () =>
      resolve.rows.length === 1
        ? { attributes: { ...(resolve.rows[0].options as object) } }
        : null,
    [resolve.rows],
  );

  // Fetch related offering
  const offeringQuery = useQuery({
    queryKey: ['resource-offering-options', resolve.rows[0].uuid],
    queryFn: () =>
      marketplaceResourcesOfferingRetrieve({
        path: { uuid: resolve.rows[0].uuid },
      }).then((response) => response.data),
    staleTime: UI_STALE_TIME,
  });

  // A formula input changes billed limits, so each change is ordered and
  // priced on its own resource; it is left out of editing several at once,
  // which would copy one resource's value onto the others.
  const editableOptions = useMemo(() => {
    const resourceOptions = offeringQuery.data?.resource_options;
    if (!resourceOptions) return resourceOptions;
    const keys = (resourceOptions.order || []).filter(
      (key) => resourceOptions.options?.[key]?.type !== 'component_formula',
    );
    return {
      ...resourceOptions,
      order: keys,
      options: Object.fromEntries(
        keys.map((key) => [key, resourceOptions.options[key]]),
      ),
    };
  }, [offeringQuery.data]);

  const updateOptionsMutation = useManagedMutation<
    any,
    any,
    { attributes: any }
  >({
    mutationFn: (formData) =>
      Promise.all(
        resolve.rows.map((row) =>
          marketplaceResourcesUpdateOptions({
            path: { uuid: row.uuid },
            body: {
              options: Object.fromEntries(
                Object.entries(formData.attributes || {}).filter(
                  ([key]) => key in (editableOptions?.options || {}),
                ),
              ),
            },
          }),
        ),
      ),
    successMessage: translate('Options have been updated'),
    errorMessage: translate('Unable to update options.'),
    refetch: resolve.refetch,
  });

  return (
    <Form
      onSubmit={(values: { attributes: any }) =>
        updateOptionsMutation.mutateAsync(values)
      }
      initialValues={initialValues}
    >
      {({
        handleSubmit,
        submitting,
        modifiedSinceLastSubmit,
        hasValidationErrors,
        hasSubmitErrors,
      }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Edit resource options')}
            iconNode={<PencilSimpleIcon weight="bold" />}
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  disabled={
                    hasValidationErrors ||
                    (hasSubmitErrors && !modifiedSinceLastSubmit) ||
                    offeringQuery.isLoading ||
                    !!offeringQuery.error
                  }
                  submitting={submitting}
                  label={translate('Confirm')}
                  variant="primary"
                />
              </>
            }
          >
            {offeringQuery.isLoading ? (
              <LoadingSpinner />
            ) : offeringQuery.error ? (
              <LoadingErred loadData={offeringQuery.refetch} className="mb-3" />
            ) : editableOptions?.order.length ? (
              <OptionsForm
                options={editableOptions}
                offeringUuid={offeringQuery.data?.uuid}
                allModelsOption={getAllModelsOption(editableOptions)}
                referenceInputs={false}
              />
            ) : (
              translate(
                'There are no resource options defined in the offering.',
              )
            )}
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
