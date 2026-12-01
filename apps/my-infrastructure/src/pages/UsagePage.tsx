import { useMemo, useState } from 'react';
import { getDateLocale, translate } from 'waldur-i18n-runtime';
import { InvoiceItemDetail, Project, Resource } from 'waldur-js-client';
import { Column, renderFieldOrDash, SimpleTable } from 'waldur-table';
import {
  Card,
  CardContent,
  EmptyState,
  LoadingSpinner,
  SegmentedControl,
  StatCardGrid,
} from 'waldur-ui';

import { costFooter, PageHeader } from '../components';
import { useFormatMoney } from '../format';
import { monthCost } from '../pricing';
import {
  INSTANCE_TYPE,
  TENANT_TYPE,
  useProjectInvoiceItems,
  useProjectResourcesByUrl,
} from '../queries';

/** Platform types in the words this app uses for them. */
export const typeLabel = (
  offeringType?: string,
  offeringName?: string | null,
) => {
  switch (offeringType) {
    case TENANT_TYPE:
      return translate('Compute quota');
    case INSTANCE_TYPE:
      return translate('Virtual machines');
    case 'OpenStack.Volume':
      return translate('Volumes');
    case 'Rancher.Cluster':
      return translate('Kubernetes');
    default:
      return offeringName || translate('Other');
  }
};

interface ResourceCost {
  key: string;
  name: string;
  type: string;
  /** What was billed, one line per item: "CPU · 720 hours". */
  lines: string[];
  cost: number;
}

/**
 * The billed component of an item. Item names lead with the resource, which
 * the row already names ("Data Analytics (OpenStack Cloud / Large) / CPU"):
 * keep what follows the last " / ".
 */
const componentName = (name?: string) =>
  name?.includes(' / ') ? name.slice(name.lastIndexOf(' / ') + 3) : name;

const describeItem = (item: InvoiceItemDetail) =>
  [
    componentName(item.name),
    item.quantity && item.measured_unit
      ? `${Number(item.quantity)} ${item.measured_unit}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

/** The month's items summed per resource, most expensive first. */
export const groupByResource = (
  items: InvoiceItemDetail[],
  resources: Map<string, Resource>,
): ResourceCost[] => {
  const groups = new Map<string, ResourceCost>();
  for (const item of items) {
    const key = item.resource ?? `item:${item.uuid}`;
    const resource = item.resource ? resources.get(item.resource) : undefined;
    const group = groups.get(key) ?? {
      key,
      name: resource?.name ?? item.name ?? translate('Unnamed charge'),
      type: typeLabel(resource?.offering_type, item.offering_name),
      lines: [],
      cost: 0,
    };
    group.lines.push(describeItem(item));
    group.cost += Number(item.price) || 0;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.cost - a.cost);
};

/** The first day of this month, or of the month before it. */
const monthOf = (offset: 0 | -1) => {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() + offset);
  return date;
};

export const UsagePage = ({ project }: { project: Project }) => {
  const [offset, setOffset] = useState<0 | -1>(0);
  const month = monthOf(offset);
  const items = useProjectInvoiceItems(
    project.uuid,
    month.getFullYear(),
    month.getMonth() + 1,
  );
  const resources = useProjectResourcesByUrl(project.uuid);
  const formatMoney = useFormatMoney();

  const rows = useMemo(
    () =>
      items.data && resources.data
        ? groupByResource(items.data, resources.data)
        : [],
    [items.data, resources.data],
  );
  const total = rows.reduce((sum, row) => sum + row.cost, 0);
  const byType = useMemo(() => {
    const sums = new Map<string, { cost: number; count: number }>();
    for (const row of rows) {
      const entry = sums.get(row.type) ?? { cost: 0, count: 0 };
      entry.cost += row.cost;
      entry.count += 1;
      sums.set(row.type, entry);
    }
    return [...sums.entries()].sort((a, b) => b[1].cost - a[1].cost);
  }, [rows]);

  const columns = useMemo<Column<ResourceCost>[]>(
    () => [
      {
        title: translate('Resource'),
        render: ({ row }) => <span className="font-medium">{row.name}</span>,
      },
      { title: translate('Type'), render: ({ row }) => <>{row.type}</> },
      {
        title: translate('What was billed'),
        render: ({ row }) => (
          <div className="flex flex-col text-sm text-tertiary">
            {row.lines.map((line, index) => (
              <span key={index}>{renderFieldOrDash(line)}</span>
            ))}
          </div>
        ),
      },
      {
        title: translate('Cost'),
        className: 'text-right tabular-nums',
        headerClassName: 'text-right',
        render: ({ row }) => <>{renderFieldOrDash(formatMoney(row.cost))}</>,
      },
    ],
    [formatMoney],
  );

  const monthName = month.toLocaleDateString(getDateLocale(), {
    month: 'long',
    year: 'numeric',
  });
  const loading = items.isLoading || resources.isLoading;

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <PageHeader
        project={project}
        title={translate('Usage & billing')}
        description={translate(
          'What {project} is billed for, as it appears on the invoice.',
          { project: project.name },
        )}
      />
      <SegmentedControl
        className="self-start"
        value={String(offset)}
        onValueChange={(value: string) => setOffset(value === '-1' ? -1 : 0)}
        options={[
          { value: '0', label: translate('This month') },
          { value: '-1', label: translate('Last month') },
        ]}
      />
      {loading ? (
        <LoadingSpinner />
      ) : items.isError ? (
        <EmptyState
          title={translate('Could not load the costs')}
          message={translate('Check your connection and try again.')}
        />
      ) : rows.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              title={translate('Nothing billed for {month}', {
                month: monthName,
              })}
              message={translate(
                'If you expected charges here, your organisation may not share billing details with project members. Ask an organisation owner.',
              )}
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <StatCardGrid
            spaceless
            stats={[
              {
                label:
                  offset === 0
                    ? translate('Cost this month so far')
                    : translate('Total for {month}', { month: monthName }),
                value: formatMoney(total),
                footer:
                  offset === 0
                    ? costFooter(
                        monthCost(total, true, project.billing_price_estimate),
                        formatMoney,
                      )
                    : undefined,
              },
              ...byType.slice(0, 3).map(([type, entry]) => ({
                label: type,
                value: formatMoney(entry.cost),
                footer: translate('{count} resources', { count: entry.count }),
              })),
            ]}
          />
          <SimpleTable rows={rows} rowKey="key" columns={columns} />
        </>
      )}
    </div>
  );
};
