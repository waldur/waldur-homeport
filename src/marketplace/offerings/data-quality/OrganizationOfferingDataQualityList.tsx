import { FC, useMemo } from 'react';
import {
  marketplaceProviderOfferingsList,
  ProviderOfferingDetails,
} from 'waldur-js-client';

import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { OfferingStateCell } from '@/marketplace/offerings/list/OfferingStateCell';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { useCustomer } from '@/workspace/hooks';

import { countBySeverity, SEVERITY_ORDER } from './lintLabels';
import { OfferingLintFindings, SeverityBadge } from './OfferingLintFindings';
import { useOfferingLint } from './useOfferingLint';

// One request per row, made as the row renders: a page of the table holds
// as many as the page size.
const LintCounts: FC<{ offeringUuid: string }> = ({ offeringUuid }) => {
  const { data, isLoading, isError } = useOfferingLint(offeringUuid);
  if (isLoading) return <span className="text-tertiary">…</span>;
  if (isError || !data) {
    return <span className="text-tertiary">{translate('Unavailable')}</span>;
  }
  if (!data.findings.length) {
    return <span className="text-success">{translate('No findings')}</span>;
  }
  const counts = countBySeverity(data.findings);
  return (
    <div className="flex flex-wrap gap-1">
      {SEVERITY_ORDER.filter((severity) => counts[severity] > 0).map(
        (severity) => (
          <SeverityBadge
            key={severity}
            severity={severity}
            count={counts[severity]}
          />
        ),
      )}
    </div>
  );
};

/** Nothing without a current organization: no filter would list them all. */
export const OrganizationOfferingDataQualityList: FC = () => {
  const customer = useCustomer();
  return customer?.uuid ? (
    <OfferingDataQualityTable customerUuid={customer.uuid} />
  ) : null;
};

const OfferingDataQualityTable: FC<{ customerUuid: string }> = ({
  customerUuid,
}) => {
  const filter = useMemo(
    () => ({
      customer_uuid: customerUuid,
      state: ['Active', 'Draft', 'Paused', 'Unavailable'],
      field: ['uuid', 'name', 'state', 'category_title', 'customer_uuid'],
    }),
    [customerUuid],
  );
  const tableProps = useTable({
    table: 'OrganizationOfferingDataQuality',
    fetchData: createFetcher(marketplaceProviderOfferingsList),
    filter,
    queryField: 'name',
  });
  const columns = useMemo<Column<ProviderOfferingDetails>[]>(
    () => [
      {
        title: translate('Offering'),
        orderField: 'name',
        render: ({ row }) => (
          <Link
            state="marketplace-offering-update"
            params={{
              uuid: row.customer_uuid,
              offering_uuid: row.uuid,
              tab: 'data_quality',
            }}
            label={row.name}
          />
        ),
      },
      {
        title: translate('Category'),
        render: ({ row }) => renderFieldOrDash(row.category_title),
      },
      { title: translate('State'), render: OfferingStateCell },
      {
        title: translate('Findings'),
        render: ({ row }) => <LintCounts offeringUuid={row.uuid} />,
      },
    ],
    [],
  );
  return (
    <Table<ProviderOfferingDetails>
      {...tableProps}
      columns={columns}
      title={translate('Offering data quality')}
      verboseName={translate('offerings')}
      hasQuery
      expandableRow={({ row }) => (
        <OfferingLintFindings offeringUuid={row.uuid} />
      )}
    />
  );
};
