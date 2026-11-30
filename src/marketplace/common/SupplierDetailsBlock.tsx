import { FC } from 'react';
import { SupplierDetails } from 'waldur-js-client';

import { getDateLocale } from 'waldur-i18n-runtime';
import { PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';

const joinParts = (parts: Array<string | undefined>, separator: string) =>
  parts.filter(Boolean).join(separator);

/** The country's name in the UI language, or the code when it has none. */
const getCountryName = (code?: string) => {
  if (!code) {
    return undefined;
  }
  try {
    return (
      new Intl.DisplayNames([getDateLocale()], { type: 'region' }).of(code) ??
      code
    );
  } catch {
    return code;
  }
};

/**
 * The address from its structured parts; the free-text address only when
 * there are none, since an organization often fills in both with the same.
 */
const getAddress = (details: SupplierDetails) => {
  const street = joinParts([details.street, details.house_nr], ' ');
  const cityLine = joinParts([details.postal, details.city], ' ');
  const structured = joinParts([street, cityLine], ', ');
  return joinParts(
    [structured || details.address, getCountryName(details.country)],
    ', ',
  );
};

/**
 * The provider's details for a purchase order, shown only when the provider
 * has chosen to share them, and only the ones it has filled in.
 */
export const SupplierDetailsBlock: FC<{
  details?: SupplierDetails | null;
  className?: string;
}> = ({ details, className }) => {
  if (!details || !Object.values(details).some(Boolean)) {
    return null;
  }
  const address = getAddress(details);
  return (
    <div className={className} data-testid="supplier-details">
      <h6 className="mb-2">{translate('Supplier')}</h6>
      <PropertyList variant="summary" space={1.5}>
        <PropertyItem label={translate('Name')} value={details.name} />
        <PropertyItem label={translate('Address')} value={address} />
        <PropertyItem label={translate('Phone')} value={details.phone_number} />
        <PropertyItem label={translate('Email')} value={details.email} />
        <PropertyItem label={translate('VAT code')} value={details.vat_code} />
        <PropertyItem
          label={translate('Registration number')}
          value={details.registration_code}
        />
        <PropertyItem
          label={translate('Contact details')}
          value={
            details.contact_details ? (
              <span className="whitespace-pre-line">
                {details.contact_details}
              </span>
            ) : undefined
          }
        />
      </PropertyList>
    </div>
  );
};
