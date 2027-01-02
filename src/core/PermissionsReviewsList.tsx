import { FunctionComponent } from 'react';
import {
  CustomerPermissionReview,
  ProjectPermissionReview,
  ReviewedMember,
} from 'waldur-js-client';

import { Badge, PropertyItem } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { ReviewCloseAction } from '@/customer/team/ReviewCloseButton';
import { useTeamTableTabs } from '@/customer/team/tabs';
import { translate } from '@/i18n';
import { useTeamTableTabs as useProjectTeamTableTabs } from '@/project/team/tabs';
import { propVal } from '@/property/propertyFields';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { useProject } from '@/workspace/hooks';

const memberNames = (members: ReviewedMember[]) =>
  members.map((member) => member.full_name || member.email);

/** Who was confirmed and who was removed, as recorded on completion. */
const MembershipReviewExpandableRow: FunctionComponent<{
  row: ProjectPermissionReview | CustomerPermissionReview;
}> = ({ row }) => (
  <ExpandableContainer asTable>
    <PropertyItem
      label={translate('Confirmed')}
      value={propVal.list(memberNames(row.confirmed_members))}
    />
    <PropertyItem
      label={translate('Removed')}
      value={propVal.list(memberNames(row.removed_members))}
    />
  </ExpandableContainer>
);

interface PermissionsReviewsListProps {
  tableProps: ReturnType<typeof useTable>;
  scope: 'customer' | 'project';
}

export const PermissionsReviewsList: FunctionComponent<
  PermissionsReviewsListProps
> = ({ tableProps, scope }) => {
  const project = useProject();
  const projectTableTabs = useProjectTeamTableTabs(project);
  const customerTableTabs = useTeamTableTabs();
  const tableTabs = scope === 'project' ? projectTableTabs : customerTableTabs;
  return (
    <Table
      {...tableProps}
      tabs={tableTabs}
      columns={[
        {
          title: translate('Opened'),
          render: ({ row }) => <>{formatDate(row.created)}</>,
          orderField: 'created',
          export: (row) => formatDate(row.created),
        },
        {
          title: translate('Completed'),
          render: ({ row }) =>
            renderFieldOrDash(row.closed && formatDate(row.closed)),
          export: (row) =>
            renderFieldOrDash(row.closed && formatDate(row.closed)),
        },
        {
          title: translate('Reviewer'),
          render: ({ row }) => <>{renderFieldOrDash(row.reviewer_full_name)}</>,
          export: (row) => renderFieldOrDash(row.reviewer_full_name),
        },
        {
          title: translate('State'),
          render: ({ row }) =>
            row.is_pending ? (
              <Badge variant="warning" tone="outline">
                {translate('Pending')}
              </Badge>
            ) : (
              <Badge variant="success" tone="outline">
                {translate('Completed')}
              </Badge>
            ),
          export: (row) =>
            row.is_pending ? translate('Pending') : translate('Completed'),
        },
      ]}
      verboseName={translate('membership reviews')}
      expandableRow={MembershipReviewExpandableRow}
      isRowExpandable={(row) => !row.is_pending}
      rowActions={({ row }) =>
        row.is_pending ? (
          <ActionsDropdown row={row}>
            <ReviewCloseAction row={row} scope={scope} />
          </ActionsDropdown>
        ) : null
      }
      enableExport
    />
  );
};
