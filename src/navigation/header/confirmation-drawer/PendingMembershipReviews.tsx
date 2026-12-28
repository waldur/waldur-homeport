import { UsersThreeIcon } from '@phosphor-icons/react';
import React from 'react';
import {
  projectPermissionsReviewsList,
  ProjectPermissionReview,
} from 'waldur-js-client';

import { Badge } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { isReviewOverdue } from '@/project/MembershipReviewWarningBar';
import { ActionItem } from '@/resource/actions/ActionItem';
import { router } from '@/router';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';

import { PENDING_MEMBERSHIP_REVIEWS_FILTER } from './constants';

/** One row per project whose membership review waits for this user. */
export const PendingMembershipReviews: React.FC<{}> = () => {
  const tableProps = useTable({
    table: 'pending-membership-reviews',
    fetchData: createFetcher(projectPermissionsReviewsList),
    filter: PENDING_MEMBERSHIP_REVIEWS_FILTER,
  });

  return (
    <Table<ProjectPermissionReview>
      {...tableProps}
      columns={[
        {
          title: translate('Project'),
          render: ({ row }) => row.project_name,
        },
        {
          title: translate('Created'),
          render: ({ row }) => <>{formatDateTime(row.created)}</>,
          orderField: 'created',
        },
        {
          title: translate('State'),
          render: ({ row }) =>
            isReviewOverdue(row.created) ? (
              <Badge variant="warning" tone="outline">
                {translate('Overdue')}
              </Badge>
            ) : (
              <Badge variant="neutral" tone="outline">
                {translate('Due')}
              </Badge>
            ),
        },
      ]}
      title={translate('Pending membership reviews')}
      // A section of the drawer, so the small title and toolbar of a table
      // in a dialog (FeatureRulesDialog), not a page table's.
      headerClassName="min-h-[40px] py-0"
      titleClassName="h4 font-medium text-secondary"
      hideRefresh
      verboseName={translate('membership reviews')}
      initialSorting={{ field: 'created', mode: 'asc' }}
      initialPageSize={5}
      minHeight="auto"
      rowActions={({ row }) => (
        <ActionsDropdown row={row} refetch={tableProps.fetch} side="bottom">
          <ActionItem
            title={translate('Review')}
            iconNode={<UsersThreeIcon weight="bold" />}
            action={() =>
              router.stateService.go('project.dashboard', {
                uuid: row.project_uuid,
              })
            }
          />
        </ActionsDropdown>
      )}
    />
  );
};
