import { UserRoleDetails } from 'waldur-js-client';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import { Column } from '@/table/types';

const renderDate = (value?: string | null) =>
  value ? formatDate(value) : DASH_ESCAPE_CODE;

/** What helps a reviewer spot who has left, after the Team table's columns,
 * drawn like its Role expiration dates. */
export const getMembershipReviewColumns = (): Column<UserRoleDetails>[] => [
  {
    title: translate('Joined'),
    render: ({ row }) => renderDate(row.created),
    export: (row) => renderDate(row.created),
    id: 'created',
    keys: ['created'],
  },
];
