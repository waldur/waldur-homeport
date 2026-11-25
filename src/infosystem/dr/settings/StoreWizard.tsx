import { ArchiveIcon, CaretLeftIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import {
  DrStore,
  DrStoreRequest,
  infosystemDrStoresCreate,
  infosystemDrStoresPartialUpdate,
} from 'waldur-js-client';

import { BaseButton, PropertyItem, PropertyList } from 'waldur-ui';
import {
  Wizard,
  WizardFooterRenderProps,
  WizardStepProps,
} from 'waldur-wizard';

import { required } from '@/core/validators';
import {
  BooleanGroup,
  NumberGroup,
  SecretGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
} from '@/form';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { propVal } from '@/property/propertyFields';

import { DR_QUERY_KEY } from '../labels';

import { RefusalJump, StepModal, toSubmitErrors } from './wizardErrors';

interface StoreValues {
  name: string;
  endpoint: string;
  region: string;
  bucket: string;
  verify_ssl: boolean;
  access_key: string;
  secret_key: string;
  encryption: string;
  object_lock_days: number | string;
  transfer_endpoint: string;
  transfer_network: string;
  transfer_image: string;
  transfer_flavor: string;
}

const FIELD_STEPS: Record<keyof StoreValues, number> = {
  name: 0,
  endpoint: 0,
  region: 0,
  bucket: 0,
  verify_ssl: 0,
  access_key: 1,
  secret_key: 1,
  encryption: 2,
  object_lock_days: 2,
  transfer_endpoint: 2,
  transfer_network: 2,
  transfer_image: 2,
  transfer_flavor: 2,
};

export const getEncryptionLabel = (encryption: string) =>
  ({
    none: translate('None'),
    'client-side': translate('Client-side'),
    'sse-kms': translate('Server-side with KMS'),
  })[encryption] ?? encryption;

/**
 * The body of a store request. A secret key left empty on an edit keeps the
 * stored one: it is never read back, so it is sent only when given.
 */
const toStoreRequest = (
  values: StoreValues,
  customer: string,
  editing: boolean,
): Partial<DrStoreRequest> => {
  const body: Partial<DrStoreRequest> = {
    name: values.name,
    endpoint: values.endpoint,
    region: values.region || '',
    bucket: values.bucket,
    verify_ssl: Boolean(values.verify_ssl),
    access_key: values.access_key,
    encryption: values.encryption as DrStoreRequest['encryption'],
    object_lock_days:
      values.object_lock_days === '' || values.object_lock_days === null
        ? null
        : Number(values.object_lock_days),
    transfer_endpoint: values.transfer_endpoint || '',
    transfer_network: values.transfer_network || '',
    transfer_image: values.transfer_image || '',
    transfer_flavor: values.transfer_flavor || '',
  };
  if (values.secret_key) body.secret_key = values.secret_key;
  if (!editing) body.customer = customer;
  return body;
};

const toValues = (store?: DrStore): StoreValues => ({
  name: store?.name || '',
  endpoint: store?.endpoint || '',
  region: store?.region || '',
  bucket: store?.bucket || '',
  verify_ssl: store?.verify_ssl ?? true,
  access_key: store?.access_key || '',
  secret_key: '',
  encryption: store?.encryption || 'none',
  object_lock_days: store?.object_lock_days ?? '',
  transfer_endpoint: store?.transfer_endpoint || '',
  transfer_network: store?.transfer_network || '',
  transfer_image: store?.transfer_image || '',
  transfer_flavor: store?.transfer_flavor || '',
});

interface StoreData {
  editing: boolean;
}

const ConnectionStep: FC<WizardStepProps> = (props) => (
  <StepModal {...props}>
    <p className="mb-4 text-sm text-tertiary">
      {translate(
        'A package store is an S3 bucket the backups of the infosystems are written to. A recovery and a validation read them back from it.',
      )}
    </p>
    <StringGroup
      name="name"
      label={translate('Name')}
      required
      validate={required}
    />
    <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
      <StringGroup
        name="endpoint"
        label={translate('Endpoint')}
        required
        validate={required}
        placeholder="https://s3.example.com"
      />
      <StringGroup
        name="region"
        label={translate('Region')}
        description={translate('Empty when the store has none.')}
      />
    </div>
    <StringGroup
      name="bucket"
      label={translate('Bucket')}
      required
      validate={required}
    />
    <BooleanGroup
      name="verify_ssl"
      label={translate('Verify the TLS certificate')}
      description={translate(
        'Turn off only for a store with a self-signed certificate.',
      )}
    />
  </StepModal>
);

const CredentialsStep: FC<WizardStepProps> = (props) => {
  const { editing } = props.data as StoreData;
  return (
    <StepModal {...props}>
      <p className="mb-4 text-sm text-tertiary">
        {translate(
          'The keys of an account that may write to the bucket. The secret key is stored encrypted and never shown again.',
        )}
      </p>
      <StringGroup
        name="access_key"
        label={translate('Access key')}
        required
        validate={required}
      />
      <SecretGroup
        name="secret_key"
        label={translate('Secret key')}
        required={!editing}
        validate={editing ? undefined : required}
        description={
          editing ? translate('Leave empty to keep the stored one.') : undefined
        }
      />
    </StepModal>
  );
};

const ProtectionStep: FC<WizardStepProps> = (props) => (
  <StepModal {...props}>
    <SelectGroup
      name="encryption"
      label={translate('Encryption')}
      options={['none', 'client-side', 'sse-kms'].map((value) => ({
        value,
        label: getEncryptionLabel(value),
      }))}
      simpleValue
      isClearable={false}
      description={translate(
        'How packages are encrypted at rest; each package records it.',
      )}
    />
    <NumberGroup
      name="object_lock_days"
      label={translate('Object lock (days)')}
      min={1}
      description={translate(
        'How long the store refuses to delete or overwrite a package. Empty for no lock.',
      )}
    />
    <h3 className="mt-2 mb-1 text-sm font-semibold text-primary">
      {translate('How a transfer VM reaches the store')}
    </h3>
    <p className="mb-3 text-sm text-tertiary">
      {translate(
        "A capture's disks never pass through the portal: a short-lived VM in the infosystem's own cloud reads them and writes them here.",
      )}
    </p>
    <StringGroup
      name="transfer_endpoint"
      label={translate('Transfer endpoint')}
      description={translate(
        "The store's address as a VM in the cloud reaches it. Empty for the endpoint.",
      )}
    />
    <div className="grid grid-cols-1 gap-x-5 md:grid-cols-3">
      <StringGroup
        name="transfer_network"
        label={translate('Network')}
        description={translate('The network the VM reaches the store on.')}
      />
      <StringGroup
        name="transfer_image"
        label={translate('VM image')}
        description={translate('Any image with Python 3.')}
      />
      <StringGroup name="transfer_flavor" label={translate('Flavor')} />
    </div>
  </StepModal>
);

const ReviewStep: FC<WizardStepProps> = (props) => {
  const values = props.values as StoreValues;
  const { editing } = props.data as StoreData;
  return (
    <StepModal {...props}>
      <RefusalJump props={props} fieldSteps={FIELD_STEPS} />
      <PropertyList variant="summary" data-testid="dr-store-review">
        <PropertyItem label={translate('Name')} value={values.name} />
        <PropertyItem label={translate('Endpoint')} value={values.endpoint} />
        <PropertyItem label={translate('Region')} value={values.region} />
        <PropertyItem label={translate('Bucket')} value={values.bucket} />
        <PropertyItem
          label={translate('Verify the TLS certificate')}
          value={propVal.boolean(values.verify_ssl)}
        />
        <PropertyItem
          label={translate('Access key')}
          value={values.access_key}
        />
        <PropertyItem
          label={translate('Secret key')}
          value={
            values.secret_key
              ? translate('Set')
              : editing
                ? translate('Kept as stored')
                : null
          }
        />
        <PropertyItem
          label={translate('Encryption')}
          value={getEncryptionLabel(values.encryption)}
        />
        <PropertyItem
          label={translate('Object lock')}
          value={
            values.object_lock_days
              ? translate('{days} days', { days: values.object_lock_days })
              : translate('None')
          }
        />
        <PropertyItem
          label={translate('Transfer endpoint')}
          value={values.transfer_endpoint}
        />
      </PropertyList>
      <p className="mt-3 mb-0 text-sm text-tertiary">
        {translate(
          'The store is checked when a backup first writes to it: the portal has no connection test yet.',
        )}
      </p>
    </StepModal>
  );
};

const getSteps = () => [
  { key: 'connection', label: translate('Connection'), completed: false },
  { key: 'credentials', label: translate('Credentials'), completed: false },
  {
    key: 'protection',
    label: translate('Protection at rest'),
    completed: false,
  },
  { key: 'review', label: translate('Review'), completed: false },
];

const WIZARD_FORMS = [
  ConnectionStep,
  CredentialsStep,
  ProtectionStep,
  ReviewStep,
];

/**
 * Adds a package store to the organization, or changes one. Opened from
 * another dialog (the protection wizard), it goes back there when done,
 * with the new store, or with nothing when left.
 */
export const StoreWizard: FC<{
  resolve: {
    customer: string;
    store?: DrStore;
    onDone?(store?: DrStore): void;
  };
}> = ({ resolve: { customer, store, onDone } }) => {
  const editing = Boolean(store);
  const save = useManagedMutation<DrStore, unknown, StoreValues>({
    mutationFn: (values) => {
      const body = toStoreRequest(values, customer, editing);
      return (
        store
          ? infosystemDrStoresPartialUpdate({
              path: { uuid: store.uuid },
              body,
            })
          : infosystemDrStoresCreate({ body: body as DrStoreRequest })
      ).then((response) => response.data as DrStore);
    },
    successMessage: editing
      ? translate('The package store has been updated.')
      : translate('The package store has been added.'),
    errorMessage: translate('Unable to save the package store.'),
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
    closeModal: !onDone,
  });
  const initialValues = useMemo(() => toValues(store), [store]);
  const steps = useMemo(getSteps, []);
  return (
    <Wizard<StoreValues>
      title={
        editing
          ? translate('Edit package store')
          : translate('Add package store')
      }
      steps={steps}
      wizardForms={WIZARD_FORMS}
      initialValues={initialValues}
      data={{ editing }}
      submitLabel={translate('Save')}
      modalProps={{ iconNode: <ArchiveIcon weight="bold" /> }}
      renderFooter={
        onDone
          ? (props: WizardFooterRenderProps<StoreValues>) => (
              <>
                {props.step > 0 && (
                  <BaseButton
                    variant="tertiary"
                    size="lg"
                    className="me-auto"
                    label={translate('Back')}
                    iconNode={<CaretLeftIcon weight="bold" />}
                    onClick={props.onPrev}
                  />
                )}
                <BaseButton
                  variant="secondary"
                  size="lg"
                  label={translate('Back to protection')}
                  onClick={() => onDone()}
                />
                <SubmitButton
                  submitting={props.submitting}
                  label={
                    props.step === props.totalSteps - 1
                      ? translate('Save')
                      : translate('Next')
                  }
                  onClick={props.handleSubmit}
                />
              </>
            )
          : undefined
      }
      onSubmit={async (values) => {
        try {
          const created = await save.mutateAsync(values);
          onDone?.(created as DrStore);
        } catch (error) {
          return toSubmitErrors(error, Object.keys(FIELD_STEPS));
        }
      }}
    />
  );
};
