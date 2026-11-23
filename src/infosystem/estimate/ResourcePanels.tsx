import { FC, useState } from 'react';
import { EstimateResource } from 'waldur-js-client';

import {
  BaseButton,
  FormField,
  FormLabel,
  FormText,
  HelpIcon,
  NativeSelect,
  NumberInput,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import { useOfferingPlans } from '../hooks';

import {
  Addition,
  describePlanPrice,
  describeUnitPrice,
  formatLimit,
  getLimitLines,
  ResourceEdit,
} from './scenario';
import { useCopyTargets } from './useSuggestions';

/** The minus sign, not the hyphen a plain negative number is written with. */
const MINUS = '\u2212';

/**
 * A difference in money with its sign before the currency: "+€203.00",
 * "−€1,202.64", and no sign for nothing.
 */
export const signed = (value: string | number | null | undefined) => {
  if (value === null || value === undefined || value === '') return value;
  const number = Number(value);
  const amount = defaultCurrency(Math.abs(number));
  if (!number) return amount;
  return `${number < 0 ? MINUS : '+'}${amount}`;
};

/**
 * What a change does to the monthly bill: "+€203.00 / month", with "plus
 * usage" when usage is billed on top, and "Billed by usage" when that is
 * all it adds — never a free-looking "€0.00 / month".
 */
export const formatMonthlyEffect = (
  difference: string | number,
  plusUsage: boolean,
) => {
  if (plusUsage && !Number(difference)) return translate('Billed by usage');
  return plusUsage
    ? translate('{amount} / month plus usage', { amount: signed(difference) })
    : translate('{amount} / month', { amount: signed(difference) });
};

/** Red when a figure grows, green when it shrinks. */
export const differenceClass = (value: string | number) => {
  const number = Number(value);
  if (number > 0) return 'text-danger';
  if (number < 0) return 'text-success';
  return 'text-tertiary';
};

interface PanelProps {
  resource: EstimateResource;
  edit: ResourceEdit | undefined;
  onChange(edit: ResourceEdit): void;
  onClose(): void;
}

/**
 * One line per limit of the resource: what it is now, the new value, the
 * price of one unit and what the line costs a month before and after.
 */
export const ResizePanel: FC<PanelProps> = ({
  resource,
  edit,
  onChange,
  onClose,
}) => {
  const lines = getLimitLines(resource, edit);
  const unit = resource.changed_plan_unit || resource.plan_unit;
  return (
    <div className="flex flex-col gap-3" data-testid="resize-panel">
      {lines.length ? (
        <Table density="compact" scrollable={false}>
          <TableHeader>
            <TableRow hoverable={false}>
              <TableHead>{translate('Component')}</TableHead>
              <TableHead>{translate('Now')}</TableHead>
              <TableHead>{translate('New value')}</TableHead>
              <TableHead>
                <span className="inline-flex items-center gap-1">
                  {translate('Unit price')}
                  <HelpIcon
                    label={translate(
                      'The price of one unit for one billing period of the plan. The monthly cost counts the days or hours of the month it is priced for.',
                    )}
                  />
                </span>
              </TableHead>
              <TableHead className="text-end">
                {translate('Monthly cost')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => {
              const typed = edit?.limits?.[line.type];
              return (
                <TableRow key={line.type} hoverable={false}>
                  <TableCell>{line.price?.name || line.type}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {line.current === undefined
                      ? '—'
                      : formatLimit(line.current, line.price, line.type)}
                  </TableCell>
                  <TableCell className="min-w-40">
                    <NumberInput
                      aria-label={translate('New {component}', {
                        component: line.price?.name || line.type,
                      })}
                      value={typed ?? line.changed ?? ''}
                      min={0}
                      unit={line.price?.measured_unit || undefined}
                      onValueChange={(value) =>
                        onChange({
                          ...edit,
                          limits: { ...edit?.limits, [line.type]: value },
                        })
                      }
                    />
                  </TableCell>
                  <TableCell className="text-sm text-tertiary">
                    {line.price && Number(line.price.unit_price)
                      ? describeUnitPrice(line.price, unit)
                      : translate('No price')}
                  </TableCell>
                  <TableCell className="text-end whitespace-nowrap">
                    {line.price ? (
                      <>
                        {defaultCurrency(line.price.current)} →{' '}
                        {defaultCurrency(line.price.changed)}
                        {Number(line.price.difference) !== 0 && (
                          <span
                            className={`ms-2 ${differenceClass(line.price.difference)}`}
                          >
                            {signed(line.price.difference)}
                          </span>
                        )}
                      </>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        <FormText>
          {translate('This resource has no limits to change.')}
        </FormText>
      )}
      <div className="flex gap-2">
        <BaseButton
          size="sm"
          variant="tertiary"
          label={translate('Done')}
          onClick={onClose}
        />
        {edit?.limits && (
          <BaseButton
            size="sm"
            variant="tertiary-ghost"
            label={translate('Reset limits')}
            onClick={() => onChange({ ...edit, limits: undefined })}
          />
        )}
      </div>
    </div>
  );
};

/** Another plan of the same offering, each with its price. */
export const PlanPanel: FC<PanelProps> = ({
  resource,
  edit,
  onChange,
  onClose,
}) => {
  const { data: offering, isLoading } = useOfferingPlans(
    resource.offering_uuid,
  );
  const plans = (offering?.plans || []).filter(
    (plan) => !plan.archived || plan.uuid === resource.plan_uuid,
  );
  const value = edit?.plan || resource.plan_uuid || '';
  return (
    <div className="flex flex-col gap-3" data-testid="plan-panel">
      {isLoading ? (
        <LoadingSpinner />
      ) : (
        <FormField className="max-w-xl">
          <FormLabel>
            {translate('Plan of {offering}', {
              offering: resource.offering_name,
            })}
          </FormLabel>
          <NativeSelect
            value={value}
            onChange={(event) =>
              onChange({
                ...edit,
                plan:
                  event.target.value === resource.plan_uuid
                    ? undefined
                    : event.target.value,
              })
            }
          >
            {!resource.plan_uuid && (
              <option value="">{translate('No plan')}</option>
            )}
            {plans.map((plan) => (
              <option key={plan.uuid} value={plan.uuid}>
                {plan.uuid === resource.plan_uuid
                  ? translate('{plan} (current): {price}', {
                      plan: plan.name,
                      price: describePlanPrice(plan),
                    })
                  : translate('{plan}: {price}', {
                      plan: plan.name,
                      price: describePlanPrice(plan),
                    })}
              </option>
            ))}
          </NativeSelect>
          {plans.length < 2 && (
            <FormText>
              {translate('The offering has no other plan to switch to.')}
            </FormText>
          )}
        </FormField>
      )}
      <div>
        <BaseButton
          size="sm"
          variant="tertiary"
          label={translate('Done')}
          onClick={onClose}
        />
      </div>
    </div>
  );
};

interface CopyPanelProps {
  resource: EstimateResource;
  infosystemUuid: string;
  /** Projects the copy may go to, when the infosystem has none. */
  projects?: { uuid: string; name: string }[];
  onAdd(addition: Omit<Addition, 'key'>): void;
  onClose(): void;
}

/**
 * Where a copy of the resource goes: an offering of its provider, other
 * sites first, and a plan of it, with the resource's limits.
 */
export const CopyPanel: FC<CopyPanelProps> = ({
  resource,
  infosystemUuid,
  projects,
  onAdd,
  onClose,
}) => {
  const { data: targets, isLoading } = useCopyTargets(
    infosystemUuid,
    resource.uuid,
  );
  const [offering, setOffering] = useState<string>();
  const [plan, setPlan] = useState<string>();
  const [project, setProject] = useState(resource.project_uuid || '');
  const target =
    targets?.find((item) => item.offering_uuid === offering) || targets?.[0];
  const planUuid =
    plan && target?.plans.some((item) => item.uuid === plan)
      ? plan
      : target?.default_plan_uuid;
  const description = target?.plans.find(
    (item) => item.uuid === planUuid,
  )?.description;
  // Offerings are often named after their site: "EE03 (Harku)".
  const siteLabel = (item: NonNullable<typeof target>) => {
    const named = !item.site || item.offering_name.includes(item.site);
    const name = named
      ? item.offering_name
      : translate('{offering}, site {site}', {
          offering: item.offering_name,
          site: item.site,
        });
    return item.same_site && item.site
      ? translate('{name} (same site)', { name })
      : name;
  };
  return (
    <div className="flex flex-col gap-3" data-testid="copy-panel">
      {isLoading ? (
        <LoadingSpinner />
      ) : !target ? (
        <FormText>
          {translate('No offering is available for a copy of this resource.')}
        </FormText>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-x-5 gap-y-3">
          <FormField>
            <FormLabel>{translate('Offering')}</FormLabel>
            <NativeSelect
              value={target.offering_uuid}
              onChange={(event) => {
                setOffering(event.target.value);
                setPlan(undefined);
              }}
            >
              {targets.map((item) => (
                <option key={item.offering_uuid} value={item.offering_uuid}>
                  {siteLabel(item)}
                </option>
              ))}
            </NativeSelect>
            {target.same_site && targets.length === 1 && (
              <FormText>
                {translate(
                  'No offering of this provider runs at another site, so the copy shares the site of the original.',
                )}
              </FormText>
            )}
          </FormField>
          <FormField>
            <FormLabel>{translate('Plan')}</FormLabel>
            <NativeSelect
              value={planUuid}
              onChange={(event) => setPlan(event.target.value)}
            >
              {target.plans.map((item) => (
                <option key={item.uuid} value={item.uuid}>
                  {item.name}
                </option>
              ))}
            </NativeSelect>
            {description && <FormText>{description}</FormText>}
          </FormField>
          {projects && (
            <FormField>
              <FormLabel>{translate('Project')}</FormLabel>
              <NativeSelect
                value={project}
                onChange={(event) => setProject(event.target.value)}
              >
                {projects.map((item) => (
                  <option key={item.uuid} value={item.uuid}>
                    {item.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}
        </div>
      )}
      <div className="flex gap-2">
        {target && (
          <BaseButton
            size="sm"
            variant="primary"
            label={translate('Add copy')}
            onClick={() => {
              onAdd({
                plan: planUuid,
                project: project || undefined,
                name: translate('{name} (copy)', { name: resource.name }),
                limits: resource.limits,
              });
              onClose();
            }}
          />
        )}
        <BaseButton
          size="sm"
          variant="tertiary"
          label={translate('Cancel')}
          onClick={onClose}
        />
      </div>
    </div>
  );
};
