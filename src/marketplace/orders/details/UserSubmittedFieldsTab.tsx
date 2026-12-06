import { OfferingOptions } from 'waldur-js-client';

import { PropertyCard, PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import { getOptionGroupKeys } from '@/marketplace/common/optionGroups';
import { NoResult } from '@/navigation/header/search/NoResult';

/**
 * The submitted values as the customer saw them on the order form: the
 * offering's inputs step by step (by group, then in its order), under their
 * current labels. Attributes that are not inputs of the offering follow,
 * under their key.
 */
export const getSubmittedFields = (
  attributes: Record<string, unknown> | undefined,
  options: OfferingOptions | undefined,
): Array<{ key: string; label: string; value: unknown }> => {
  if (!attributes) {
    return [];
  }
  const ordered = getOptionGroupKeys(options)
    .flatMap(({ keys }) => keys)
    .filter((key) => key in attributes);
  const listed = new Set(ordered);
  return [
    ...ordered,
    ...Object.keys(attributes).filter((key) => !listed.has(key)),
  ].map((key) => ({
    key,
    label: options?.options?.[key]?.label || key,
    value: attributes[key],
  }));
};

export const UserSubmittedFieldsTab = ({ order, offering }) => {
  const entries = getSubmittedFields(order.attributes, offering?.options);
  const hasEntries = entries.length > 0;

  return (
    <PropertyCard title={translate('User submitted fields')}>
      {hasEntries ? (
        <PropertyList detailsMode>
          {entries.map(({ key, label, value }) => (
            <PropertyItem
              key={key}
              label={label}
              // The label is the option's current one; the key is what the
              // order holds, for the API and for support.
              description={label === key ? undefined : key}
              value={JSON.stringify(value)}
              hasCopy
            />
          ))}
        </PropertyList>
      ) : (
        <NoResult
          title={translate('No user submitted fields')}
          message={translate(
            'This order was placed without any custom field values.',
          )}
          noAction
        />
      )}
    </PropertyCard>
  );
};
