import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { OfferingComponent } from 'waldur-js-client';
import { formatComponentQuantity } from 'waldur-marketplace';
import { Column, renderFieldOrDash, Table, useTable } from 'waldur-table';

import type { OfferingRequestedTotals } from '../contributions/recommendedAmounts';
import { componentUnit } from '../requestedLines';

type Amounts = Record<string, number>;

interface AmountsComparisonProps {
  /** What the amounts are of, unique among the tables on the page. */
  id: string;
  components: OfferingComponent[];
  requested: Amounts;
  /** Null until recommended, or for a viewer who may not read it. */
  recommended?: Amounts | null;
  /** Absent when there is no award, or the viewer may not read it. */
  awarded?: Amounts | null;
  /**
   * What the proposal requests of the whole offering. The recommendation is
   * made for the offering, so with more than one request on it the total is
   * shown beside this request's amounts.
   */
  offeringRequested?: OfferingRequestedTotals | null;
}

const amountColumn = (
  title: string,
  amounts: Amounts,
): Column<OfferingComponent> => ({
  title,
  render: ({ row }) => {
    const amount = amounts[row.type];
    return (
      <>
        {renderFieldOrDash(
          amount === undefined || amount === null
            ? null
            : formatComponentQuantity(amount, {
                ...row,
                // With its limit period: "10 GB per month".
                measured_unit: componentUnit(row),
              }),
        )}
      </>
    );
  },
});

/**
 * What was requested of an offering, what its team recommends and what is
 * awarded, side by side per component. A column the viewer has nothing to
 * read in is left out.
 */
export const AmountsComparison: FC<AmountsComparisonProps> = ({
  id,
  components,
  requested,
  recommended,
  awarded,
  offeringRequested,
}) => {
  const sharesOffering = (offeringRequested?.requests ?? 0) > 1;
  const tableProps = useTable({
    // The components are part of the key, so other ones are other rows.
    table: ['amounts', id, ...components.map(({ type }) => type)].join('-'),
    // Every row: there is no pager.
    fetchData: () =>
      Promise.resolve({ rows: components, resultCount: components.length }),
  });
  return (
    <Table<OfferingComponent>
      {...tableProps}
      rowKey="type"
      columns={[
        {
          title: translate('Component'),
          render: ({ row }) => <>{row.name || row.type}</>,
        },
        amountColumn(translate('Requested'), requested),
        ...(sharesOffering
          ? [
              amountColumn(
                translate('Requested on this offering'),
                offeringRequested?.amounts ?? {},
              ),
            ]
          : []),
        ...(recommended
          ? [
              amountColumn(
                sharesOffering
                  ? translate('Recommended for this offering')
                  : translate('Recommended'),
                recommended,
              ),
            ]
          : []),
        ...(awarded ? [amountColumn(translate('Awarded'), awarded)] : []),
      ]}
      hideRefresh
      hideIfEmpty
      hasPagination={false}
      minHeight="auto"
      title={translate('Amounts')}
      // The design's nested table, the same in a dialog: a 40px title band,
      // 16px at the sides. With no pager, the card's own border is the frame.
      className="overflow-hidden [--table-edge-px:16px] [&>[data-slot=card-header]]:[--card-header-mx:0px] [&>[data-slot=card-header]]:[--card-header-px:16px] [&_[data-slot=table-responsive]]:border-0! [&_[data-slot=table-responsive]]:rounded-none!"
      headerClassName="min-h-[40px] py-0 [&>[data-slot=card-toolbar]]:my-0"
      titleClassName="text-base leading-6! font-medium text-secondary"
      bodyClassName="p-0"
    />
  );
};
