import { TrashIcon } from '@phosphor-icons/react';
import { FC, ReactNode, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  nestedReviewerProfileExpertiseDestroy,
  nestedReviewerProfileExpertiseList,
  ProficiencyLevelEnum,
  ReviewerExpertise,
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
import { Badge, BadgeVariant, MenuActionItem } from 'waldur-ui';

import { ExpertiseBulkRemoveButton } from './ExpertiseBulkRemoveButton';
import { REVIEWER_TABLES } from './reviewerLists';

// One cool hue per level, deeper as the level rises: none of the status
// colours, since a level is not good or bad.
const PROFICIENCY_VARIANTS: Record<ProficiencyLevelEnum, BadgeVariant> = {
  basic: 'teal',
  familiar: 'blue',
  expert: 'indigo',
};

const proficiencyLabel = (level: ProficiencyLevelEnum): string =>
  ({
    expert: translate('Expert'),
    familiar: translate('Familiar'),
    basic: translate('Basic'),
  })[level] ?? level;

const ExpertiseRowActions: FC<{
  row: ReviewerExpertise;
  refetch(): void;
  profile: { uuid: string };
}> = ({ row, refetch, profile }) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      nestedReviewerProfileExpertiseDestroy({
        path: { reviewer_profile_uuid: profile.uuid, uuid: row.uuid },
      }),
    successMessage: translate('Expertise keyword has been removed.'),
    errorMessage: translate('Unable to remove expertise keyword.'),
    refetch,
    confirmation: {
      title: translate('Remove expertise keyword'),
      body: translate('Remove "{keyword}" from your expertise?', {
        keyword: row.expertise_keyword,
      }),
      options: { forDeletion: true },
    },
  });
  return (
    <ActionsDropdown row={row}>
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
 * The keywords on the user's own reviewer profile, which call teams match
 * them to proposals by, with removing one or several. Adding is
 * `ExpertiseFormDialog`, opened by the page.
 */
export const ReviewerExpertiseList: FC<{
  profile: { uuid: string };
  /** Shown for an empty list, in place of the table's own words. */
  placeholder?: ReactNode;
}> = ({ profile, placeholder }) => {
  const fetchData = useMemo(
    () =>
      createFetcher(nestedReviewerProfileExpertiseList, {
        path: { reviewer_profile_uuid: profile.uuid },
      }),
    [profile.uuid],
  );
  const tableProps = useTable({ table: REVIEWER_TABLES.expertise, fetchData });

  const columns: Column<ReviewerExpertise>[] = [
    {
      title: translate('Keyword'),
      render: ({ row }) => (
        <span className="text-primary">{row.expertise_keyword}</span>
      ),
    },
    {
      title: translate('Category'),
      render: ({ row }) => renderFieldOrDash(row.expertise_category_name),
    },
    {
      title: translate('Proficiency'),
      render: ({ row }) =>
        row.proficiency_level ? (
          <Badge
            variant={PROFICIENCY_VARIANTS[row.proficiency_level] ?? 'blue'}
            shape="pill"
            tone="outline"
          >
            {proficiencyLabel(row.proficiency_level)}
          </Badge>
        ) : (
          renderFieldOrDash(null)
        ),
    },
    {
      title: translate('Years of experience'),
      render: ({ row }) => renderFieldOrDash(row.years_experience),
    },
  ];

  return (
    <Table<ReviewerExpertise>
      {...tableProps}
      columns={columns}
      verboseName={translate('expertise keywords')}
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
        <ExpertiseRowActions
          row={row}
          refetch={tableProps.fetch}
          profile={profile}
        />
      )}
      enableMultiSelect
      multiSelectActions={({ rows, refetch }) => (
        <ExpertiseBulkRemoveButton
          rows={rows}
          refetch={refetch}
          profile={profile}
        />
      )}
    />
  );
};
