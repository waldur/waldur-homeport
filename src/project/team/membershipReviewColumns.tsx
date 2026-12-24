import { UserRoleDetails } from 'waldur-js-client';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import { Column } from '@/table/types';

// #892 mockup: `user_last_login` is new data the team list does not carry yet.
type ReviewedMember = UserRoleDetails & { user_last_login?: string | null };

const renderDate = (value?: string | null) =>
  value ? formatDate(value) : DASH_ESCAPE_CODE;

/** What helps a reviewer spot who has left, after the Team table's columns,
 * drawn like its Role expiration dates. */
export const getMembershipReviewColumns = (): Column<ReviewedMember>[] => [
  {
    title: translate('Joined'),
    render: ({ row }) => renderDate(row.created),
    export: (row) => renderDate(row.created),
    id: 'created',
    keys: ['created'],
  },
  {
    title: translate('Last activity'),
    render: ({ row }) => renderDate(row.user_last_login),
    export: (row) => renderDate(row.user_last_login),
    id: 'user_last_login',
    keys: ['user_last_login'],
  },
];
