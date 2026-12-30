import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { FC, ReactNode, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  nestedReviewerProfilePublicationsDestroy,
  nestedReviewerProfilePublicationsList,
  ReviewerPublication,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import {
  ActionsDropdown,
  Column,
  createFetcher,
  renderFieldOrDash,
  Table,
  useTable,
} from 'waldur-table';
import { ExternalLink, MenuActionItem, useModal } from 'waldur-ui';

import { PublicationFormDialog } from './PublicationFormDialog';
import { PublicationsBulkRemoveButton } from './PublicationsBulkRemoveButton';
import { REVIEWER_TABLES } from './reviewerLists';

const PublicationRowActions: FC<{
  row: ReviewerPublication;
  refetch(): void;
  profile: { uuid: string };
}> = ({ row, refetch, profile }) => {
  const { openDialog } = useModal();
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      nestedReviewerProfilePublicationsDestroy({
        path: { reviewer_profile_uuid: profile.uuid, uuid: row.uuid },
      }),
    successMessage: translate('Publication has been removed.'),
    errorMessage: translate('Unable to remove publication.'),
    refetch,
    confirmation: {
      title: translate('Remove publication'),
      body: translate('Remove "{title}" from your publications?', {
        title: row.title,
      }),
      options: { forDeletion: true },
    },
  });
  return (
    <ActionsDropdown row={row}>
      <MenuActionItem
        label={translate('Edit')}
        iconNode={<PencilSimpleIcon weight="bold" />}
        action={() =>
          openDialog(PublicationFormDialog, {
            resolve: { publication: row, profile },
            size: 'sm',
          })
        }
      />
      <MenuActionItem
        label={translate('Remove')}
        iconNode={<TrashIcon weight="bold" />}
        iconColor="danger"
        className="text-danger"
        disabled={isPending}
        action={() => mutate()}
      />
    </ActionsDropdown>
  );
};

/**
 * The publications on the user's own reviewer profile, newest first as the
 * API lists them, with editing one and removing one or several. Adding is
 * `PublicationFormDialog`, opened by the page.
 */
export const ReviewerPublicationsList: FC<{
  profile: { uuid: string };
  /** Shown for an empty list, in place of the table's own words. */
  placeholder?: ReactNode;
}> = ({ profile, placeholder }) => {
  const fetchData = useMemo(
    () =>
      createFetcher(nestedReviewerProfilePublicationsList, {
        path: { reviewer_profile_uuid: profile.uuid },
      }),
    [profile.uuid],
  );
  const tableProps = useTable({
    table: REVIEWER_TABLES.publications,
    fetchData,
  });

  const columns: Column<ReviewerPublication>[] = [
    {
      title: translate('Title'),
      ellipsis: false,
      render: ({ row }) => (
        <div className="py-2">
          <div className="text-primary">{row.title}</div>
          {row.doi && (
            <small className="text-quaternary">
              {translate('DOI')}:{' '}
              <ExternalLink
                url={`https://doi.org/${row.doi}`}
                label={row.doi}
              />
            </small>
          )}
        </div>
      ),
    },
    {
      title: translate('Venue'),
      render: ({ row }) => renderFieldOrDash(row.venue),
    },
    {
      title: translate('Year'),
      render: ({ row }) => row.publication_year,
    },
    {
      title: translate('In matching'),
      render: ({ row }) =>
        row.is_excluded_from_matching
          ? translate('Excluded')
          : translate('Included'),
    },
  ];

  return (
    <Table<ReviewerPublication>
      {...tableProps}
      columns={columns}
      verboseName={translate('publications')}
      // The page names the list and adds to it: the bar is only for removing
      // the rows ticked.
      hasActionBar={tableProps.selectedRows?.length > 0}
      hideTitle
      hideRefresh
      placeholderComponent={placeholder}
      minHeight="auto"
      cardBordered={false}
      bodyClassName="p-0"
      rowActions={({ row }) => (
        <PublicationRowActions
          row={row}
          refetch={tableProps.fetch}
          profile={profile}
        />
      )}
      enableMultiSelect
      multiSelectActions={({ rows, refetch }) => (
        <PublicationsBulkRemoveButton
          rows={rows}
          refetch={refetch}
          profile={profile}
        />
      )}
    />
  );
};
