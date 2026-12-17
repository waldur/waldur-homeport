import { FC, useMemo } from 'react';
import { useFormState } from 'react-final-form';
import { ArrowLicense } from 'waldur-js-client';

import { AlertItem, Badge } from 'waldur-ui';
import { WizardForm, WizardFormStepProps } from 'waldur-wizard';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';

import { useDiscoverLicenses } from '../../api';

const AvailableLicenseTable = ({
  availableLicenses,
  customerMappingUuid,
  vendorName,
}: {
  availableLicenses: ArrowLicense[];
  customerMappingUuid: string;
  vendorName: string;
}) => {
  // Table props for available licenses (with selection)
  const availableTableProps = useTable({
    table: 'ArrowLicensesAvailable',
    fetchData: () =>
      Promise.resolve({
        rows: availableLicenses,
        resultCount: availableLicenses.length,
      }),
    filter: useMemo(
      () => ({ customerMappingUuid, vendorName }),
      [customerMappingUuid, vendorName],
    ),
  });

  return (
    <Table<ArrowLicense>
      {...availableTableProps}
      rows={availableLicenses}
      columns={[
        {
          title: translate('License'),
          render: ({ row }) => (
            <div>
              <div className="text-primary">
                {row.friendly_name || row.offer_name}
              </div>
              <div className="text-quaternary small">
                {row.license_reference}
              </div>
            </div>
          ),
        },
        {
          title: translate('SKU'),
          render: ({ row }) => <>{row.offer_sku}</>,
        },
      ]}
      rowKey="license_reference"
      verboseName={translate('licenses')}
      hasActionBar={false}
      hasPagination={false}
      fieldType="checkbox"
      fieldName="selectedLicenses"
    />
  );
};

const LinkedLicensesTable = ({
  linkedLicenses,
  customerMappingUuid,
  vendorName,
}: {
  linkedLicenses: ArrowLicense[];
  customerMappingUuid: string;
  vendorName: string;
}) => {
  // Table props for linked licenses (display only)
  const linkedTableProps = useTable({
    table: 'ArrowLicensesLinked',
    fetchData: () =>
      Promise.resolve({
        rows: linkedLicenses,
        resultCount: linkedLicenses.length,
      }),
    filter: useMemo(
      () => ({ customerMappingUuid, vendorName }),
      [customerMappingUuid, vendorName],
    ),
  });

  return (
    <div className="mt-4">
      <h6 className="text-quaternary mb-2.5">
        {translate('Already imported licenses')}
      </h6>
      <Table<ArrowLicense>
        {...linkedTableProps}
        rows={linkedLicenses}
        columns={[
          {
            title: translate('License'),
            render: ({ row }) => (
              <div className="text-quaternary">
                <div>{row.friendly_name || row.offer_name}</div>
                <div className="small">{row.license_reference}</div>
              </div>
            ),
          },
          {
            title: translate('SKU'),
            render: ({ row }) => (
              <span className="text-quaternary">{row.offer_sku}</span>
            ),
          },
          {
            title: '',
            render: () => (
              <Badge variant="success" tone="outline">
                {translate('Imported')}
              </Badge>
            ),
          },
        ]}
        rowKey="license_reference"
        verboseName={translate('imported licenses')}
        hasActionBar={false}
        hasPagination={false}
      />
    </div>
  );
};

export const Step4SelectLicenses: FC<WizardFormStepProps> = (props) => {
  const { values } = useFormState({
    subscription: { values: true },
  });

  const customerMappingUuid = values?.customerMapping?.uuid;
  const vendorName = values?.vendorOffering?.arrow_vendor_name;
  const vendorNameLower = vendorName?.toLowerCase() || '';

  // Fetch licenses data using the existing hook
  const { data, isLoading } = useDiscoverLicenses(customerMappingUuid || '');

  // Process and filter the data
  const { availableLicenses, linkedLicenses } = useMemo(() => {
    if (!data) {
      return { availableLicenses: [], linkedLicenses: [] };
    }

    // Get set of already linked license references
    const linkedRefs = new Set<string>(
      (data.waldur_resources || [])
        .filter((r) => r.backend_id)
        .map((r) => r.backend_id),
    );

    // Filter licenses by vendor name and mark linked ones
    const allLicenses: ArrowLicense[] = (data.arrow_licenses || [])
      .filter((lic) => lic.vendor_name?.toLowerCase() === vendorNameLower)
      .map((lic) => ({
        ...lic,
        is_linked: linkedRefs.has(lic.license_reference),
      }));

    return {
      availableLicenses: allLicenses.filter((lic) => !lic['is_linked']),
      linkedLicenses: allLicenses.filter((lic) => lic['is_linked']),
    };
  }, [data, vendorNameLower]);

  return (
    <WizardForm {...props}>
      {isLoading ? (
        <div className="text-center py-8">
          <LoadingSpinner />
        </div>
      ) : (
        <div>
          <p className="text-quaternary mb-4">
            {translate(
              'Select the Arrow licenses to import as Waldur resources.',
            )}
          </p>

          {availableLicenses.length === 0 && linkedLicenses.length === 0 && (
            <AlertItem
              type="floating"
              variant="info"
              title={translate('No licenses found for vendor "{vendor}".', {
                vendor: vendorName,
              })}
            />
          )}

          {availableLicenses.length > 0 && (
            <AvailableLicenseTable
              availableLicenses={availableLicenses}
              customerMappingUuid={customerMappingUuid}
              vendorName={vendorName}
            />
          )}

          {linkedLicenses.length > 0 && (
            <LinkedLicensesTable
              linkedLicenses={linkedLicenses}
              customerMappingUuid={customerMappingUuid}
              vendorName={vendorName}
            />
          )}
        </div>
      )}
    </WizardForm>
  );
};
