import { PlusCircleIcon, TrashIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Field } from 'react-final-form';
import { FieldArray } from 'react-final-form-arrays';
import { getAllPages } from 'waldur-api-client';
import { FormGroup, NumberField, SelectField } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { scienceSubDomainsList } from 'waldur-js-client';
import { Badge, BaseButton } from 'waldur-ui';

import {
  isCompleteScienceField,
  MAX_SCIENCE_FIELDS,
  parseShare,
  primaryScienceFieldIndex,
  ScienceFieldRow,
  scienceFieldsTotal,
} from './scienceFields';

interface SubDomainOption {
  uuid: string;
  label: string;
}

const codeAndName = (item: { code?: string; name: string }) =>
  item.code ? `${item.code} ${item.name}` : item.name;

interface OwnProps {
  name: string;
  /** The call's own label, in place of the default. */
  label?: string;
  required?: boolean;
  disabled?: boolean;
}

/**
 * The research fields a proposal names: each a science sub-domain with a
 * share in whole percent, up to MAX_SCIENCE_FIELDS of them. The shares total
 * 100 once the proposal is submitted; a draft may be saved short of it. The
 * largest share, the first listed on a tie, routes the proposal to a panel.
 */
export const ScienceFieldsField: FC<OwnProps> = ({
  name,
  label,
  required,
  disabled,
}) => {
  // One list for every row, rather than a fetch per row.
  const { data: subDomains = [], isLoading } = useQuery({
    queryKey: ['ProposalScienceSubDomains'],
    queryFn: () =>
      getAllPages((page) =>
        scienceSubDomainsList({ query: { page, page_size: 300 } }),
      ).then((data) =>
        data.map<SubDomainOption>((sub) => ({
          uuid: sub.uuid,
          label: `${codeAndName({ code: sub.domain_code, name: sub.domain_name })} › ${codeAndName(sub)}`,
        })),
      ),
    staleTime: 5 * 60 * 1000,
  });

  return (
    <FormGroup
      label={label || translate('Science fields')}
      required={required}
      space={4}
      description={translate(
        'The research fields of the project, each with its share in percent. The shares must total 100% to submit; the field with the largest share decides which panel evaluates the proposal.',
      )}
    >
      <FieldArray<ScienceFieldRow> name={name}>
        {({ fields }) => (
          <ScienceFieldRows
            fields={fields}
            subDomains={subDomains}
            isLoading={isLoading}
            disabled={disabled}
            renamed={Boolean(label)}
          />
        )}
      </FieldArray>
    </FormGroup>
  );
};

const ScienceFieldRows: FC<{
  fields: any;
  subDomains: SubDomainOption[];
  isLoading: boolean;
  disabled?: boolean;
  /** The call has its own word for these, so the texts name none. */
  renamed?: boolean;
}> = ({ fields, subDomains, isLoading, disabled, renamed }) => {
  const rows: ScienceFieldRow[] = fields.value ?? [];
  const total = scienceFieldsTotal(rows);
  const primary = primaryScienceFieldIndex(rows);
  const completeCount = rows.filter(isCompleteScienceField).length;
  const taken = useMemo(
    () => new Set(rows.map((row) => row.sub_domain).filter(Boolean)),
    [rows],
  );
  return (
    <div className="flex flex-col gap-1.5">
      {fields.length === 0 ? (
        <div className="text-quaternary small">
          {renamed
            ? translate('None given yet.')
            : translate('No science fields given yet.')}
        </div>
      ) : (
        <div className="flex gap-1.5 text-quaternary small">
          <span className="grow">{translate('Sub-domain')}</span>
          <span className="w-24">{translate('Share, %')}</span>
          {/* Under the primary badge and the remove button. */}
          <span className="w-28" />
        </div>
      )}
      {fields.map((fieldName: string, index: number) => (
        <div
          key={fieldName}
          className="flex gap-1.5 items-center"
          data-testid="science-field-row"
        >
          <div className="grow">
            <Field
              name={`${fieldName}.sub_domain`}
              render={({ input, meta }) => (
                <SelectField
                  input={input}
                  meta={meta}
                  options={subDomains.filter(
                    (option) =>
                      option.uuid === input.value || !taken.has(option.uuid),
                  )}
                  getOptionValue={(option: SubDomainOption) => option.uuid}
                  getOptionLabel={(option: SubDomainOption) => option.label}
                  simpleValue
                  isLoading={isLoading}
                  isDisabled={disabled}
                  placeholder={translate('Select a sub-domain...')}
                />
              )}
            />
          </div>
          <div className="w-24">
            <Field
              name={`${fieldName}.share`}
              parse={parseShare}
              render={({ input, meta }) => (
                <NumberField
                  input={input}
                  meta={meta}
                  min={1}
                  max={100}
                  step={1}
                  disabled={disabled}
                />
              )}
            />
          </div>
          <div className="w-28 flex items-center justify-end gap-1.5">
            {index === primary && completeCount > 1 && (
              <Badge variant="primary" size="sm">
                {translate('Primary')}
              </Badge>
            )}
            {!disabled && (
              <BaseButton
                tooltip={translate('Remove')}
                iconNode={<TrashIcon weight="bold" />}
                onClick={() => fields.remove(index)}
                variant="text-danger"
                size="sm"
              />
            )}
          </div>
        </div>
      ))}
      {fields.length > 0 && (
        <div
          className={
            total === 100 ? 'text-quaternary small' : 'text-danger small'
          }
          data-testid="science-fields-total"
        >
          {translate('Total: {total} of 100%', { total })}
        </div>
      )}
      {!disabled && fields.length < MAX_SCIENCE_FIELDS && (
        <div>
          <BaseButton
            type="button"
            variant="text-primary"
            size="sm"
            iconNode={<PlusCircleIcon weight="bold" />}
            label={renamed ? translate('Add') : translate('Add science field')}
            onClick={() =>
              fields.push({
                sub_domain: null,
                share: Math.max(100 - total, 0) || '',
              })
            }
          />
        </div>
      )}
    </div>
  );
};
