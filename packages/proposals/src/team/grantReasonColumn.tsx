import { translate } from 'waldur-i18n-runtime';
import { Column, renderFieldOrDash } from 'waldur-table';

/**
 * Why each role was granted, as its granter recorded it -- the signed
 * contract a reviewer's access rests on, say. The backend leaves it empty for
 * a viewer who does not manage the team, except on their own row.
 */
export const getGrantReasonColumn = <
  T extends { grant_reason?: string | null },
>(): Column<T> => ({
  title: translate('Reason'),
  render: ({ row }) => renderFieldOrDash(row.grant_reason),
  export: (row) => row.grant_reason || '',
  ellipsis: true,
  id: 'grant_reason',
  keys: ['grant_reason'],
});
