import { FC, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  DASH_ESCAPE_CODE,
  ExpandableContainer,
  Table,
  useTable,
} from 'waldur-table';

import {
  componentRows,
  DemandComponentRow,
  DemandRoundRow,
  describePoolLeft,
  formatDemandAmount,
} from './offeringDemand';

const amount = (value: number | null) =>
  value ? formatDemandAmount(value) : DASH_ESCAPE_CODE;

const pool = (value: DemandComponentRow['roundPool']) =>
  value ? describePoolLeft(value) : DASH_ESCAPE_CODE;

/**
 * A demand row opened: per component, what the round's proposals ask and
 * were awarded, and what the call's pools have left.
 */
export const DemandComponentsRow: FC<{ row: DemandRoundRow }> = ({ row }) => {
  const components = useMemo(() => componentRows(row), [row]);
  const tableProps = useTable({
    table: `demand-components-${row.key}`,
    fetchData: () =>
      Promise.resolve({ rows: components, resultCount: components.length }),
  });
  return (
    <ExpandableContainer>
      <Table<DemandComponentRow>
        {...tableProps}
        minHeight="auto"
        columns={[
          {
            title: translate('Component'),
            render: ({ row: component }) => (
              <>
                <span className="text-primary">{component.label}</span>
                {component.unit ? (
                  <span className="text-tertiary"> ({component.unit})</span>
                ) : null}
              </>
            ),
          },
          {
            title: translate('Pending, requested'),
            render: ({ row: component }) => (
              <>{amount(component.pendingRequested)}</>
            ),
          },
          {
            title: translate('Accepted, requested'),
            render: ({ row: component }) => (
              <>{amount(component.acceptedRequested)}</>
            ),
          },
          {
            title: translate('Awarded'),
            render: ({ row: component }) => <>{amount(component.awarded)}</>,
          },
          {
            title: translate('Round pool'),
            render: ({ row: component }) => <>{pool(component.roundPool)}</>,
          },
          {
            title: translate('Call pool'),
            render: ({ row: component }) => <>{pool(component.callPool)}</>,
          },
        ]}
        verboseName={translate('components')}
        emptyMessage={translate('No amounts were asked for in this round.')}
        hideTitle
        hasActionBar={false}
        placeholderHasRetry={false}
      />
    </ExpandableContainer>
  );
};
