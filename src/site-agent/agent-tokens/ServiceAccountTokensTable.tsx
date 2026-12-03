import { FC, useMemo } from 'react';
import {
  ServiceAccountToken,
  serviceAccountTokensList,
} from 'waldur-js-client';

import { Badge, Code } from 'waldur-ui';

import { formatDate, formatRelative } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { PersonalAccessTokenStatus } from '@/user/personal-access-tokens/PersonalAccessTokenStatus';

import { getServiceAccountTokenActions } from './ServiceAccountTokenActions';

const getBindingNames = (row: ServiceAccountToken) =>
  (row.allowed_scopes ?? []).map((binding) => binding.name);

interface ServiceAccountTokensTableProps {
  /** Table id, so each place keeps its own state. */
  table: string;
  filter: Record<string, string | boolean>;
  /** Inside a card that already names the list. */
  embedded?: boolean;
  /** The offering whose page this is: its tokens can be taken off it. */
  offering?: { uuid: string; name: string };
}

/** The tokens of dedicated agent users and other service accounts: they are
 * not the staff member's own, so they are listed and managed here. */
export const ServiceAccountTokensTable: FC<ServiceAccountTokensTableProps> = ({
  table,
  filter,
  embedded,
  offering,
}) => {
  // One component per offering: a new one each render would remount every
  // row's menu.
  const offeringUuid = offering?.uuid;
  const offeringName = offering?.name;
  const rowActions = useMemo(
    () =>
      getServiceAccountTokenActions(
        offeringUuid
          ? { uuid: offeringUuid, name: offeringName ?? '' }
          : undefined,
      ),
    [offeringUuid, offeringName],
  );
  const props = useTable({
    table,
    fetchData: createFetcher(serviceAccountTokensList),
    filter,
  });

  const columns: Column<ServiceAccountToken>[] = [
    {
      title: translate('Name'),
      render: ({ row }) => row.name,
      export: 'name',
    },
    {
      title: translate('User'),
      render: ({ row }) => row.username,
      export: 'username',
    },
    {
      title: translate('Restricted to'),
      // One entity per line: an agent token often serves several offerings.
      className: 'whitespace-normal min-w-48',
      render: ({ row }) => {
        const names = getBindingNames(row);
        return names.length ? (
          <div className="flex flex-col gap-0.5">
            {names.map((name, index) => (
              <span key={`${name}-${index}`}>{name}</span>
            ))}
          </div>
        ) : (
          renderFieldOrDash(null)
        );
      },
      export: (row) => getBindingNames(row).join(', '),
    },
    {
      title: translate('Token prefix'),
      render: ({ row }) => <Code>{row.token_prefix}...</Code>,
    },
    {
      title: translate('Status'),
      render: ({ row }) =>
        row.user_is_active ? (
          <PersonalAccessTokenStatus row={row} />
        ) : (
          // Deactivating the user revokes its tokens; say why.
          <Badge variant="danger" tone="outline">
            {translate('User deactivated')}
          </Badge>
        ),
    },
    {
      title: translate('Expires'),
      render: ({ row }) => formatDate(row.expires_at),
      export: 'expires_at',
    },
    {
      title: translate('Last used'),
      render: ({ row }) =>
        row.last_used_at
          ? formatRelative(row.last_used_at)
          : renderFieldOrDash(null),
    },
  ];

  return (
    <Table
      {...props}
      columns={columns}
      title={translate('Agent tokens')}
      verboseName={translate('agent tokens')}
      rowActions={rowActions}
      hideTitle={embedded}
      hasActionBar={!embedded}
      placeholderHasRetry={false}
    />
  );
};
