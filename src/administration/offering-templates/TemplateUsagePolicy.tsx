import { FC } from 'react';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { policyPeriodOptions } from '@/customer/cost-policies/utils';
import { translate } from '@/i18n';
import {
  getLimitTypeOptions,
  getSlurmActionOptions,
} from '@/marketplace/offerings/update/policies/slurmPolicyOptions';
import { propVal } from '@/property/propertyFields';
import { SimpleTable } from '@/table/SimpleTable';

/** The document section an offering template keeps its SLURM periodic usage
 * policy in. */
const USAGE_POLICY_SECTION = 'slurm_periodic_usage_policy';

type PolicyRecord = Record<string, unknown>;

interface ComponentLimit {
  type: string;
  limit: string;
}

const isRecord = (value: unknown): value is PolicyRecord =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** The periodic usage policy a template document carries, if any. */
const getUsagePolicy = (document: unknown): PolicyRecord | undefined => {
  if (!isRecord(document)) return undefined;
  const policy = document[USAGE_POLICY_SECTION];
  return isRecord(policy) ? policy : undefined;
};

const labelOf = (
  options: { value: string | number; label: string }[],
  value: unknown,
) =>
  options.find((option) => option.value === value)?.label ??
  (value === undefined || value === null ? undefined : String(value));

const asBoolean = (value: unknown) =>
  typeof value === 'boolean' ? propVal.boolean(value) : undefined;

const asText = (value: unknown) =>
  value === undefined || value === null || value === ''
    ? undefined
    : String(value);

const readWeights = (value: unknown): string[] =>
  isRecord(value)
    ? Object.entries(value).map(([name, weight]) => `${name}: ${weight}`)
    : [];

const readActions = (value: unknown): string[] => {
  const names =
    typeof value === 'string'
      ? value.split(',')
      : Array.isArray(value)
        ? value.map(String)
        : [];
  return names.map((name) => name.trim()).filter(Boolean);
};

const readComponentLimits = (value: unknown): ComponentLimit[] =>
  Array.isArray(value)
    ? value.filter(isRecord).map((item) => ({
        type: String(item.type ?? ''),
        limit:
          item.limit === undefined || item.limit === null
            ? ''
            : String(item.limit),
      }))
    : [];

/**
 * The SLURM periodic usage policy of a template document, as an offering
 * created from it gets it. Shows nothing when the document has none.
 */
export const TemplateUsagePolicy: FC<{
  document: unknown;
  /** Says that the policy is created with the offering. */
  createdWithOffering?: boolean;
  headingClassName?: string;
}> = ({ document, createdWithOffering, headingClassName }) => {
  const policy = getUsagePolicy(document);
  if (!policy) return null;
  const actionOptions = getSlurmActionOptions();
  const actions = readActions(policy.actions).map(
    (name) => labelOf(actionOptions, name) ?? name,
  );
  const limits = readComponentLimits(policy.component_limits_set);
  const appliesTo =
    policy.apply_to_all === true
      ? translate('Every organization')
      : policy.apply_to_all === false
        ? translate(
            'No organization until organization groups are added to the policy',
          )
        : undefined;
  return (
    <section
      aria-label={translate('Periodic usage policy')}
      data-testid="template-usage-policy"
    >
      <h3 className={headingClassName ?? 'text-sm font-medium mb-2.5'}>
        {translate('Periodic usage policy')}
      </h3>
      {createdWithOffering ? (
        <p className="text-quaternary text-sm mb-2.5">
          {translate(
            'The offering is created with this SLURM periodic usage policy.',
          )}
        </p>
      ) : null}
      <PropertyList variant="summary">
        <PropertyItem label={translate('Applies to')} value={appliesTo} />
        <PropertyItem
          label={translate('Actions')}
          value={propVal.list(actions)}
        />
        <PropertyItem
          label={translate('Period')}
          value={labelOf(Object.values(policyPeriodOptions), policy.period)}
        />
        <PropertyItem
          label={translate('Limit type')}
          value={labelOf(getLimitTypeOptions(), policy.limit_type)}
        />
        <PropertyItem
          label={translate('Grace ratio')}
          value={asText(policy.grace_ratio)}
        />
        <PropertyItem
          label={translate('Carryover')}
          value={asBoolean(policy.carryover_enabled)}
        />
        <PropertyItem
          label={translate('Reset raw usage each period')}
          value={asBoolean(policy.raw_usage_reset)}
        />
        <PropertyItem
          label={translate('Carryover factor')}
          value={asText(policy.carryover_factor)}
        />
        <PropertyItem
          label={translate('TRES billing')}
          value={asBoolean(policy.tres_billing_enabled)}
        />
        <PropertyItem
          label={translate('TRES billing weights')}
          value={propVal.list(readWeights(policy.tres_billing_weights))}
        />
        <PropertyItem
          label={translate('QoS strategy')}
          value={asText(policy.qos_strategy)}
        />
      </PropertyList>
      {limits.length ? (
        <SimpleTable<ComponentLimit>
          rowKey="type"
          rows={limits}
          columns={[
            {
              title: translate('Component'),
              rowHeader: true,
              render: ({ row }) => row.type,
            },
            { title: translate('Limit'), render: ({ row }) => row.limit },
          ]}
        />
      ) : null}
    </section>
  );
};
