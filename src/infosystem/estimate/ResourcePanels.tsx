import { FC } from 'react';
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
  describePlanPrice,
  describeUnitPrice,
  formatLimit,
  getLimitLines,
  ResourceEdit,
} from './scenario';

export const signed = (value: string | number) =>
  defaultCurrency(value, false, true);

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
