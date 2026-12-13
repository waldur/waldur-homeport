import { FC, useEffect, useMemo } from 'react';
import type { MissingOfferingUser } from 'waldur-js-client';

import { Badge, Tooltip } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import {
  MISSING_KINDS,
  SEVERITY_BADGE,
} from '@/marketplace/service-providers/offering-users/warnings';
import { createClientPaginatedFetcher } from '@/table/api';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import Table from '@/table/Table';
import type { TableTab } from '@/table/types';
import { useTable } from '@/table/useTable';

type MissingRow = MissingOfferingUser & {
  /** What the search box matches: whatever names the member are shown. */
  member: string;
};

const toRow = (row: MissingOfferingUser): MissingRow => ({
  ...row,
  member: [row.user_full_name, row.user_username, row.user_email]
    .filter(Boolean)
    .join(' '),
});

const MemberCell: FC<{ row: MissingOfferingUser }> = ({ row }) => {
  if (!row.user_full_name && !row.user_username && !row.user_email) {
    return (
      <Tooltip
        label={
          row.kind === 'waiting_for_consent'
            ? translate(
                'The member has not accepted the terms of service, so their profile is not shared yet.',
              )
            : translate("Hidden by the offering's user attribute settings.")
        }
      >
        <span className="text-tertiary">{translate('Hidden')}</span>
      </Tooltip>
    );
  }
  return (
    <div className="flex flex-col">
      <span>{row.user_full_name || row.user_username}</span>
      {row.user_email && (
        <span className="text-tertiary text-sm">{row.user_email}</span>
      )}
    </div>
  );
};

/**
 * Members expected to hold an account on the offering who have none. They
 * have no row in the offering users table, so they get a table of their own.
 * The rows come whole from the warnings endpoint, already loaded for the
 * banner, so the table pages them in memory.
 */
export const MissingOfferingUsersTable: FC<{
  offeringUuid: string;
  rows: MissingOfferingUser[];
  /** The panel's tabs, shared with the accounts table. */
  tabs?: TableTab[];
}> = ({ offeringUuid, rows, tabs }) => {
  const data = useMemo(() => rows.map(toRow), [rows]);
  const fetchData = useMemo(
    () => createClientPaginatedFetcher(data, { queryField: 'member' }),
    [data],
  );
  const tableProps = useTable({
    table: `missing-offering-users-${offeringUuid}`,
    fetchData,
    queryField: 'member',
  });
  // The fetcher closes over the rows: fetch again when they change.
  const { fetch } = tableProps;
  useEffect(() => {
    fetch();
  }, [data, fetch]);

  return (
    <Table<MissingRow>
      {...tableProps}
      columns={[
        {
          title: translate('Member'),
          render: ({ row }) => <MemberCell row={row} />,
          export: (row) => row.member,
          id: 'member',
          width: '25%',
        },
        {
          title: translate('Projects'),
          // Plain names: a provider does not reach its customers' projects.
          render: ({ row }) => row.projects.map((p) => p.name).join(', '),
          export: (row) => row.projects.map((p) => p.name).join(', '),
          id: 'projects',
          width: '20%',
        },
        {
          title: translate('Status'),
          render: ({ row }) => {
            const kind = MISSING_KINDS[row.kind];
            return (
              <Tooltip label={kind?.help() ?? row.kind}>
                <span>
                  <Badge
                    variant={SEVERITY_BADGE[kind?.severity ?? 'info']}
                    shape="pill"
                    tone="outline"
                  >
                    {kind?.label() ?? row.kind}
                  </Badge>
                </span>
              </Tooltip>
            );
          },
          export: (row) => MISSING_KINDS[row.kind]?.label() ?? row.kind,
          id: 'kind',
          width: '15%',
        },
        {
          title: translate('Last failure'),
          render: ({ row }) =>
            row.last_failure ? (
              <Tooltip
                label={`${row.last_failure.reason || translate('No reason reported')} · ${formatDateTime(row.last_failure.created)}`}
              >
                {/* Truncates at the column's width: a zero-width block adds
                    nothing to the column's size and fills what it gets. */}
                <span className="block w-0 min-w-full truncate">
                  {row.last_failure.reason || translate('No reason reported')}
                </span>
              </Tooltip>
            ) : (
              DASH_ESCAPE_CODE
            ),
          export: (row) => row.last_failure?.reason ?? '',
          id: 'last_failure',
          width: '40%',
          // Truncated by its own span, past the shared 300px cell cap.
          ellipsis: false,
        },
      ]}
      // One panel with the accounts table: its tabs switch the rows.
      title={translate('Offering users')}
      tabs={tabs}
      verboseName={translate('members without an account')}
      hasQuery
      enableExport
    />
  );
};
