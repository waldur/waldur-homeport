import { ReceiptIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { formatMonth, translate } from 'waldur-i18n-runtime';
import { InvoiceItemDetail, Project, Resource } from 'waldur-js-client';
import { Page, SectionCard } from 'waldur-layout';
import { CellHint, Column, renderFieldOrDash, SimpleTable } from 'waldur-table';
import {
  Card,
  CardContent,
  LoadingSpinner,
  NoResult,
  SegmentedControl,
  StatCardGrid,
} from 'waldur-ui';

import { costFooter, ProjectPageHeader } from '../components';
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
        render: ({ row }) => <>{row.name}</>,
      },
      { title: translate('Type'), render: ({ row }) => <>{row.type}</> },
      {
        title: translate('What was billed'),
        // One line: the billed components, each with its quantity in the
        // hint when there are several.
        render: ({ row }) => {
          const lines = row.lines.filter(Boolean);
          return (
            <CellHint hint={lines.length > 1 ? lines.join('; ') : undefined}>
              {renderFieldOrDash(
                lines.length > 1
                  ? lines.map((line) => line.split(' · ')[0]).join(', ')
                  : lines[0],
              )}
            </CellHint>
          );
        },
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

  const monthName = formatMonth(month);
  const loading = items.isLoading || resources.isLoading;

  return (
    <Page>
      <ProjectPageHeader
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
        <NoResult
          icon={<WarningCircleIcon weight="bold" size={24} />}
          title={translate('Could not load the costs')}
          message={translate('Check your connection and try again.')}
          noAction
        />
      ) : rows.length === 0 ? (
        <Card>
          <CardContent>
            <NoResult
              icon={<ReceiptIcon weight="bold" size={24} />}
              title={translate('Nothing billed for {month}', {
                month: monthName,
              })}
              message={translate(
                'If you expected charges here, your organization may not share billing details with project members. Ask an organization owner.',
              )}
              noAction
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
                footer:
                  entry.count === 1
                    ? translate('1 resource')
                    : translate('{count} resources', { count: entry.count }),
              })),
            ]}
          />
          <SectionCard title={translate('By resource')}>
            <SimpleTable rows={rows} rowKey="key" columns={columns} />
          </SectionCard>
        </>
      )}
    </Page>
  );
};
