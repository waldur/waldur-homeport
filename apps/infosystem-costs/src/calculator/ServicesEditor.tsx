import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  ServiceComponent,
  ServiceItemRequest,
  ServiceOffering,
  ServiceQuote,
} from 'waldur-js-client';
import {
  BaseButton,
  NativeSelect,
  NumberInput,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from 'waldur-ui';

import { defaultCurrency } from '../runtime';

/** At most this many services, as the backend allows. */
const MAX_SERVICES = 20;

/** The largest quantity the backend takes, below its ten digits. */
const MAX_QUANTITY = 9_999_999;

/** A service ordered with the infosystem: an offering, a plan and how much. */
export interface ServiceItem {
  key: string;
  offering: string;
  plan: string;
  /** Limit and usage components by type; may be empty while typed over. */
  quantities: Record<string, number>;
}

/** The services as the backend prices them: those with a plan chosen. */
export const servicesRequest = (items: ServiceItem[]): ServiceItemRequest[] =>
  items
    .filter((item) => item.offering && item.plan)
    .map((item) => ({
      key: item.key,
      offering: item.offering,
      plan: item.plan,
      quantities: Object.fromEntries(
        Object.entries(item.quantities).map(([type, amount]) => [
          type,
          String(Math.max(amount || 0, 0)),
        ]),
      ),
    }));

const newService = (items: ServiceItem[], offering?: ServiceOffering) => {
  let number = items.length + 1;
  while (items.some((item) => item.key === `service-${number}`)) {
    number += 1;
  }
  return {
    key: `service-${number}`,
    offering: offering?.uuid || '',
    plan: offering?.plans[0]?.uuid || '',
    quantities: {},
  };
};

const money = (value?: string | number | null) =>
  value === null || value === undefined ? '—' : defaultCurrency(Number(value));

/** When the quantity of a component is billed, in words. */
const quantityHint = (component: ServiceComponent) => {
  if (component.billing_type === 'usage') {
    return translate('expected per month');
  }
  switch (component.limit_period) {
    case 'total':
      return translate('in total, billed once');
    case 'quarterly':
      return translate('per quarter');
    case 'annual':
      return translate('per year');
    default:
      return translate('per month');
  }
};

/** What a component without a quantity costs, in words. */
const includedText = (component: ServiceComponent) => {
  const price = money(Number(component.price) * Number(component.amount || 1));
  return component.charge === 'one_time'
    ? translate('{name}: {price} once', { name: component.name, price })
    : translate('{name}: {price} / month', { name: component.name, price });
};

/**
 * Services ordered with the infosystem besides its infrastructure: support,
 * consulting, key management, data exchange. Each is an offering of a
 * service category on one of its plans, with how much of what it bills by
 * quantity; its price a month and once is the backend's.
 */
export const ServicesEditor: FC<{
  offerings: ServiceOffering[];
  items: ServiceItem[];
  quote?: ServiceQuote;
  onChange(items: ServiceItem[]): void;
}> = ({ offerings, items, quote, onChange }) => {
  const update = (key: string, change: Partial<ServiceItem>) =>
    onChange(
      items.map((item) => (item.key === key ? { ...item, ...change } : item)),
    );
  const categories = [
    ...new Set(offerings.map((offering) => offering.category_title)),
  ];
  const full = items.length >= MAX_SERVICES;
  return (
    <section className="flex flex-col gap-2">
      <h5 className="mb-0">{translate('Services')}</h5>
      <p className="mb-0 text-sm text-tertiary">
        {translate(
          'Support, consulting, key management, data exchange and the like, ordered beside the infrastructure. Some are billed every month, some once.',
        )}
      </p>
      {!offerings.length ? (
        <p className="mb-0 text-sm text-tertiary">
          {translate('No service offerings can be ordered here yet.')}
        </p>
      ) : (
        <>
          {items.length > 0 && (
            <Table density="compact">
              <TableHeader>
                <TableRow>
                  <TableHead>{translate('Service')}</TableHead>
                  <TableHead>{translate('Plan')}</TableHead>
                  <TableHead>{translate('How much')}</TableHead>
                  <TableHead>{translate('Per month')}</TableHead>
                  <TableHead>{translate('Once')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{translate('Actions')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const offering = offerings.find(
                    (option) => option.uuid === item.offering,
                  );
                  const plan = offering?.plans.find(
                    (option) => option.uuid === item.plan,
                  );
                  const priced = quote?.services.find(
                    (service) => service.key === item.key,
                  );
                  const label = offering?.name || translate('the service');
                  return (
                    <TableRow
                      key={item.key}
                      hoverable={false}
                      data-testid="calculator-service"
                    >
                      <TableCell className="align-top">
                        <div className="flex min-w-52 flex-col gap-1">
                          <NativeSelect
                            aria-label={translate('Service')}
                            value={item.offering}
                            onChange={(event) => {
                              const chosen = offerings.find(
                                (option) => option.uuid === event.target.value,
                              );
                              update(item.key, {
                                offering: chosen?.uuid || '',
                                plan: chosen?.plans[0]?.uuid || '',
                                quantities: {},
                              });
                            }}
                          >
                            {categories.map((category) => (
                              <optgroup key={category} label={category}>
                                {offerings
                                  .filter(
                                    (option) =>
                                      option.category_title === category,
                                  )
                                  .map((option) => (
                                    <option
                                      key={option.uuid}
                                      value={option.uuid}
                                    >
                                      {option.name}
                                    </option>
                                  ))}
                              </optgroup>
                            ))}
                          </NativeSelect>
                          {offering && (
                            <span className="text-xs text-tertiary">
                              {offering.category_title} ·{' '}
                              {offering.provider_name}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="align-top">
                        <div className="flex min-w-44 flex-col gap-1">
                          <NativeSelect
                            aria-label={translate('Plan of {name}', {
                              name: label,
                            })}
                            value={item.plan}
                            onChange={(event) =>
                              update(item.key, {
                                plan: event.target.value,
                                quantities: {},
                              })
                            }
                          >
                            {!offering?.plans.length && (
                              <option value="">
                                {translate('No plan can be ordered')}
                              </option>
                            )}
                            {(offering?.plans || []).map((option) => (
                              <option key={option.uuid} value={option.uuid}>
                                {option.name}
                              </option>
                            ))}
                          </NativeSelect>
                          {(plan?.components || [])
                            .filter((component) => !component.quantity)
                            .map((component) => (
                              <span
                                key={component.type}
                                className="text-xs text-tertiary"
                              >
                                {includedText(component)}
                              </span>
                            ))}
                        </div>
                      </TableCell>
                      <TableCell className="align-top">
                        <div className="flex min-w-40 flex-col gap-2">
                          {(plan?.components || [])
                            .filter((component) => component.quantity)
                            .map((component) => (
                              <div
                                key={component.type}
                                className="flex flex-col gap-0.5"
                              >
                                <NumberInput
                                  size="sm"
                                  aria-label={translate(
                                    '{component} of {name}',
                                    { component: component.name, name: label },
                                  )}
                                  min={0}
                                  max={MAX_QUANTITY}
                                  value={item.quantities[component.type] ?? 0}
                                  unit={
                                    component.measured_unit || component.name
                                  }
                                  onValueChange={(value) =>
                                    update(item.key, {
                                      quantities: {
                                        ...item.quantities,
                                        [component.type]: Math.max(
                                          Number(value) || 0,
                                          0,
                                        ),
                                      },
                                    })
                                  }
                                />
                                <span className="text-xs text-tertiary">
                                  {component.name} · {quantityHint(component)} ·{' '}
                                  {translate('{price} each', {
                                    price: money(component.price),
                                  })}
                                </span>
                              </div>
                            ))}
                          {plan &&
                            !plan.components.some((c) => c.quantity) &&
                            renderNothing()}
                        </div>
                      </TableCell>
                      <TableCell className="align-top text-sm">
                        {priced ? money(priced.monthly) : '…'}
                      </TableCell>
                      <TableCell className="align-top text-sm">
                        {priced ? money(priced.one_time) : '…'}
                      </TableCell>
                      <TableCell className="align-top">
                        <BaseButton
                          variant="tertiary"
                          size="sm"
                          iconNode={<TrashIcon weight="bold" />}
                          aria-label={translate('Remove {name}', {
                            name: label,
                          })}
                          onClick={() =>
                            onChange(
                              items.filter((other) => other.key !== item.key),
                            )
                          }
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <div>
            <BaseButton
              variant="tertiary"
              label={translate('Add service')}
              iconNode={<PlusIcon weight="bold" />}
              disabled={full}
              tooltip={
                full
                  ? translate('At most {count} services can be priced.', {
                      count: MAX_SERVICES,
                    })
                  : undefined
              }
              onClick={() =>
                onChange([...items, newService(items, offerings[0])])
              }
            />
          </div>
        </>
      )}
    </section>
  );
};

const renderNothing = () => (
  <span className="text-sm text-tertiary">{translate('Nothing to set')}</span>
);
