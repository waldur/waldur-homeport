import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { FC, ReactNode, useMemo } from 'react';
import { Field, useField, useForm } from 'react-final-form';
import { FieldArray } from 'react-final-form-arrays';

import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardToolbar,
  FormText,
  WarningTip,
} from 'waldur-ui';

import { RestrictionTagsField } from '@/core/restrictions/RestrictionTagsField';
import { FormGroup } from '@/form';
import { MultiCountrySelectField } from '@/form/MultiCountrySelectField';
import { AsyncSelectField, Select } from '@/form/select';
import { translate } from '@/i18n';
import {
  organizationAutocomplete,
  providerOfferingsAutocomplete,
  userAutocomplete,
} from '@/marketplace/common/autocompletes';
import { formatRoleType, getRoles } from '@/permissions/utils';
import { RemovalActionButton } from '@/table/RemovalActionButton';
import {
  getAffiliationOptions,
  getAssuranceLevelOptions,
  getOrganizationTypeOptions,
} from '@/user/support/aai-constants';
import {
  isProfileAttributeEnabled,
  ProfileAttribute,
} from '@/user/support/profileAttributes';

import { InvalidIcon } from './InvalidIcon';
import {
  canAddCondition,
  CONDITION_KINDS,
  ConditionKind,
  RuleRow,
  setConditionKind,
  USER_KINDS,
} from './rules';

export const getKindLabels = (): Record<ConditionKind, string> => ({
  roles: translate('Roles'),
  customers: translate('Organizations'),
  offerings: translate('Offerings'),
  users: translate('Users'),
  user_kinds: translate('User kind'),
  user_email_patterns: translate('Email patterns'),
  user_affiliations: translate('Affiliations'),
  user_identity_sources: translate('Identity sources'),
  user_nationalities: translate('Nationalities'),
  user_organization_types: translate('Organization types'),
  user_assurance_levels: translate('Assurance levels'),
});

const getUserKindLabel = (kind: string) =>
  ({
    regular: translate('Regular user'),
    staff: translate('Staff'),
    support: translate('Support'),
  })[kind] ?? kind;

/** The profile attribute each restriction is matched against. */
const ATTRIBUTES: Partial<Record<ConditionKind, ProfileAttribute[]>> = {
  user_email_patterns: ['email'],
  user_affiliations: ['affiliations'],
  user_identity_sources: ['identity_source'],
  user_nationalities: ['nationality', 'nationalities'],
  user_organization_types: ['organization_type'],
  user_assurance_levels: ['eduperson_assurance'],
};

const isCollected = (kind: ConditionKind) =>
  !ATTRIBUTES[kind] || ATTRIBUTES[kind].some(isProfileAttributeEnabled);

const ValueField: FC<{ name: string; kind: ConditionKind }> = ({
  name,
  kind,
}) => {
  const loadOrganizations = useMemo(
    () => organizationAutocomplete({ field: ['name', 'uuid'], o: 'name' }),
    [],
  );
  const loadOfferings = useMemo(
    () => providerOfferingsAutocomplete({ shared: true }),
    [],
  );
  const options = useMemo(
    () => ({
      user_affiliations: getAffiliationOptions(),
      user_organization_types: getOrganizationTypeOptions(),
      user_assurance_levels: getAssuranceLevelOptions(),
    }),
    [],
  );
  const label = getKindLabels()[kind];

  if (kind === 'roles') {
    const roles = getRoles(['customer', 'project', 'offering']).map((role) => ({
      uuid: role.uuid,
      name: role.name,
      label: `${role.description || role.name} (${formatRoleType(role.content_type)})`,
    }));
    return (
      <Field
        name={name}
        render={({ input }) => (
          <Select
            isMulti
            aria-label={label}
            placeholder={translate('Select roles...')}
            options={roles}
            value={roles.filter((role) =>
              (input.value || []).some((item) => item.uuid === role.uuid),
            )}
            onChange={(selected: any) =>
              input.onChange(
                (selected || []).map(({ uuid, name: roleName }) => ({
                  uuid,
                  name: roleName,
                })),
              )
            }
          />
        )}
      />
    );
  }
  if (kind === 'user_kinds') {
    const kinds = USER_KINDS.map((value) => ({
      value,
      label: getUserKindLabel(value),
    }));
    return (
      <Field
        name={name}
        render={({ input }) => (
          <Select
            isMulti
            aria-label={label}
            placeholder={translate('Select user kinds...')}
            options={kinds}
            value={kinds.filter((item) =>
              (input.value || []).includes(item.value),
            )}
            onChange={(selected: any) =>
              input.onChange((selected || []).map((item) => item.value))
            }
          />
        )}
      />
    );
  }
  if (kind === 'customers' || kind === 'offerings' || kind === 'users') {
    const config = {
      customers: {
        loadOptions: loadOrganizations,
        placeholder: translate('Select organizations...'),
      },
      offerings: {
        loadOptions: loadOfferings,
        placeholder: translate('Select offerings...'),
      },
      users: {
        loadOptions: userAutocomplete,
        placeholder: translate('Select users...'),
      },
    }[kind];
    return (
      <Field
        name={name}
        render={({ input }) => (
          <AsyncSelectField
            input={input}
            isMulti
            aria-label={label}
            placeholder={config.placeholder}
            loadOptions={config.loadOptions}
            getOptionLabel={(option: any) =>
              kind === 'users'
                ? option.email
                  ? `${option.full_name} (${option.email})`
                  : (option.full_name ?? option.name)
                : option.name
            }
            getOptionValue={(option: any) => option.uuid}
          />
        )}
      />
    );
  }
  if (kind === 'user_nationalities') {
    return (
      <Field
        name={name}
        render={({ input, meta }) => (
          <MultiCountrySelectField
            input={input}
            meta={meta}
            placeholder={translate('Select countries...')}
          />
        )}
      />
    );
  }
  return (
    <Field
      name={name}
      render={({ input, meta }) => (
        <RestrictionTagsField
          input={input}
          meta={meta}
          options={options[kind]}
          placeholder={
            kind === 'user_email_patterns'
              ? translate('Type a pattern, such as @university\\.example$')
              : undefined
          }
        />
      )}
    />
  );
};

const ConditionRowField: FC<{
  name: string;
  taken: ConditionKind[];
  onRemove: () => void;
}> = ({ name, taken, onRemove }) => {
  const form = useForm();
  const kind = useField<ConditionKind>(`${name}.kind`, {
    subscription: { value: true },
  }).input.value;
  const labels = getKindLabels();
  // A kind the deployment does not collect is not offered, but one already
  // stored stays visible with a warning: the backend still matches it.
  const kinds = CONDITION_KINDS.filter(
    (item) => item === kind || (!taken.includes(item) && isCollected(item)),
  ).map((value) => ({ value, label: labels[value] }));

  return (
    <div className="flex items-start gap-2">
      <div className="w-48 shrink-0">
        <Field
          name={`${name}.kind`}
          render={({ input }) => (
            <Select
              aria-label={translate('Condition')}
              placeholder={translate('Select condition...')}
              options={kinds}
              value={kinds.find((item) => item.value === input.value) || null}
              onChange={(choice: any) =>
                setConditionKind(form, name, choice.value)
              }
              isClearable={false}
            />
          )}
        />
      </div>
      <div className="min-w-0 flex-1">
        {kind ? (
          <ValueField key={kind} name={`${name}.value`} kind={kind} />
        ) : null}
      </div>
      <div className="flex h-10 shrink-0 items-center gap-1">
        {kind && !isCollected(kind) ? (
          <WarningTip
            label={translate(
              'This deployment does not collect this attribute, so nobody can match these values. Remove the condition to stop it excluding everyone.',
            )}
          />
        ) : null}
        <RemovalActionButton
          action={onRemove}
          tooltip={translate('Remove condition')}
          className="h-10 w-10"
        />
      </div>
    </div>
  );
};

const RuleCard: FC<{
  name: string;
  index: number;
  onRemove: () => void;
}> = ({ name, index, onRemove }) => (
  <Card bordered className="bg-secondary">
    <CardHeader className="mx-3 min-h-auto">
      <h6 className="mb-0 text-tertiary">
        {translate('Rule {index}: all of these conditions', {
          index: index + 1,
        })}
      </h6>
      <CardToolbar className="m-0">
        <BaseButton
          tooltip={translate('Remove rule')}
          onClick={onRemove}
          iconNode={<TrashIcon weight="bold" />}
          variant="text-danger"
          size="lg"
        />
      </CardToolbar>
    </CardHeader>
    <CardContent className="flex flex-col gap-2 px-3">
      <FieldArray name={`${name}.conditions`}>
        {({ fields }) => {
          const taken = (fields.value || [])
            .map((row) => row.kind)
            .filter(Boolean);
          const full = !canAddCondition(taken, isCollected);
          return (
            <>
              {fields.map((conditionName, conditionIndex) => (
                <ConditionRowField
                  key={conditionName}
                  name={conditionName}
                  taken={taken}
                  onRemove={() => fields.remove(conditionIndex)}
                />
              ))}
              <div>
                <BaseButton
                  size="sm"
                  onClick={() => fields.push({})}
                  label={translate('Add condition')}
                  iconNode={<PlusIcon weight="bold" />}
                  variant="text-primary"
                  disabled={full}
                  tooltip={
                    full
                      ? translate('Every condition is already in this rule.')
                      : undefined
                  }
                />
              </div>
            </>
          );
        }}
      </FieldArray>
    </CardContent>
  </Card>
);

const hasCondition = (rule: RuleRow) =>
  rule.conditions?.some(
    ({ kind, value }) =>
      kind && value !== undefined && (!Array.isArray(value) || value.length),
  );

export const validateRules = (rules: RuleRow[] = []) => {
  if (!rules.length) {
    return translate('Add a rule, or nobody is in the audience.');
  }
  const index = rules.findIndex((rule) => !hasCondition(rule));
  return index >= 0
    ? translate('Rule {index} has no condition with a value.', {
        index: index + 1,
      })
    : undefined;
};

/**
 * Who is in an audience: users matching any of the rules, where a rule
 * matches when all of its conditions do. Shared by feedback collectors and
 * feedback surveys.
 */
export const AudienceRulesField: FC<{
  name?: string;
  description?: ReactNode;
}> = ({ name = 'audience_rules', description }) => (
  <FormGroup
    group
    label={translate('Users matching any of these rules')}
    description={description}
  >
    <FieldArray name={name} validate={validateRules}>
      {({ fields, meta }) => (
        <div className="flex flex-col gap-3">
          {fields.map((ruleName, index) => (
            <RuleCard
              key={ruleName}
              name={ruleName}
              index={index}
              onRemove={() => fields.remove(index)}
            />
          ))}
          {meta.error && fields.length ? (
            <FormText
              variant="danger"
              as="div"
              role="alert"
              className="flex items-start gap-1.5 leading-5"
            >
              <InvalidIcon />
              {meta.error}
            </FormText>
          ) : null}
          <div>
            <BaseButton
              size="sm"
              onClick={() => fields.push({ conditions: [{}] })}
              label={translate('Add rule')}
              iconNode={<PlusIcon weight="bold" />}
              variant="text-primary"
            />
          </div>
        </div>
      )}
    </FieldArray>
  </FormGroup>
);
