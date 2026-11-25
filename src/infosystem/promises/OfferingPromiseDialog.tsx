import { ShieldCheckIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import { ProviderOfferingDetails } from 'waldur-js-client';

import { NumberGroup, SelectGroup, SubmitButton, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';
import { useManagedMutation } from '@/modal/useManagedMutation';

import {
  createOfferingPromise,
  OfferingPromise,
  OfferingPromiseBody,
  PromiseSource,
  updateOfferingPromise,
} from './api';
import { getSourceOptions } from './labels';

interface FormValues {
  availability?: number | string;
  source: PromiseSource;
  note?: string;
}

/** 0 < x ≤ 100, up to three decimals, as the API accepts it. */
const validateAvailability = (value?: number | string) => {
  if (value === undefined || value === null || value === '') {
    return translate('This field is required.');
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || number > 100) {
    return translate('Enter a percentage above 0 and at most 100.');
  }
  if (!/^\d+(\.\d{1,3})?$/.test(String(value))) {
    return translate('Use at most three decimals.');
  }
  return undefined;
};

const toBody = (values: FormValues): OfferingPromiseBody => ({
  availability: String(values.availability),
  source: values.source,
  note: values.note || '',
});

/** Sets or changes the availability an offering promises. */
export const OfferingPromiseDialog: FC<{
  resolve: {
    offering: ProviderOfferingDetails;
    promise: OfferingPromise | null;
    refetch(): void;
  };
}> = ({ resolve: { offering, promise, refetch } }) => {
  const initialValues = useMemo<FormValues>(
    () =>
      promise
        ? {
            availability: Number(promise.availability),
            source: promise.source,
            note: promise.note,
          }
        : { source: 'contract' },
    [promise],
  );
  const mutation = useManagedMutation<OfferingPromise, unknown, FormValues>({
    mutationFn: (values) =>
      promise
        ? updateOfferingPromise(promise.uuid, toBody(values))
        : createOfferingPromise(offering.uuid, toBody(values)),
    successMessage: translate('The availability promise has been saved.'),
    errorMessage: translate('Unable to save the availability promise.'),
    refetch,
  });
  return (
    <Form<FormValues>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Availability promise')}
            subtitle={
              <ScopeSubtitle
                label={translate('Offering')}
                name={offering.name}
              />
            }
            iconNode={<ShieldCheckIcon weight="bold" />}
            iconColor="success"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Save')}
                  variant="primary"
                />
              </>
            }
          >
            <NumberGroup
              name="availability"
              label={translate('Availability (%)')}
              description={translate(
                'The share of time its resources are up, such as 99.95.',
              )}
              min={0}
              max={100}
              step={0.001}
              placeholder={translate('e.g. 99.95')}
              required
              validate={validateAvailability}
            />
            <SelectGroup
              name="source"
              label={translate('Source')}
              description={translate(
                'Whether the figure is promised in a contract, aimed for, or measured.',
              )}
              options={getSourceOptions()}
              simpleValue
              isClearable={false}
            />
            <TextGroup
              name="note"
              label={translate('Note')}
              placeholder={translate('e.g. SLA section 4, measured monthly')}
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
