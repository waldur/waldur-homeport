import {
  ArrowSquareOutIcon,
  BookOpenIcon,
  DownloadSimpleIcon,
  PlusCircleIcon,
  TagIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  nestedReviewerProfileExpertiseDestroy,
  ReviewerExpertise,
  ReviewerProfile,
  ReviewerPublication,
  reviewerProfilesImportPublications,
} from 'waldur-js-client';
import { SectionCard } from 'waldur-layout';
import {
  ConnectOrcidAction,
  DisconnectOrcidAction,
  ExpertiseFormDialog,
  OrcidLogo,
  SyncOrcidAction,
} from 'waldur-proposals';
import { useManagedMutation } from 'waldur-shell';
import {
  ActionsDropdown,
  Column,
  renderFieldOrDash,
  SimpleTable,
} from 'waldur-table';
import {
  Badge,
  BadgeVariant,
  BaseButton,
  buttonVariants,
  ExternalLink,
  NoResult,
  formatDateValue,
  MenuActionItem,
  PropertyList,
  useModal,
} from 'waldur-ui';

interface SectionProps {
  profile: ReviewerProfile;
  refetch: () => void | Promise<unknown>;
}

// One cool hue per level, deeper as the level rises: none of the status
// colours, since a level is not good or bad.
const PROFICIENCY_VARIANTS: Record<string, BadgeVariant> = {
  basic: 'teal',
  familiar: 'blue',
  expert: 'indigo',
};

const PROFICIENCY_LABELS = (): Record<string, string> => ({
  expert: translate('Expert'),
  familiar: translate('Familiar'),
  basic: translate('Basic'),
});

/** The ORCID iD the profile is linked to, with Connect, Sync and Disconnect:
 * the portal's actions. */
export const OrcidSection = ({ profile, refetch }: SectionProps) => (
  <SectionCard
    id="orcid"
    title={translate('ORCID')}
    description={translate(
      'Connecting ORCID brings in your affiliations, keywords and publications; Sync reads them again.',
    )}
    actions={
      <div className="flex flex-wrap gap-1.5">
        {profile.orcid_id ? (
          <>
            <SyncOrcidAction profile={profile} refetch={refetch} />
            <DisconnectOrcidAction profile={profile} refetch={refetch} />
          </>
        ) : (
          <ConnectOrcidAction profile={profile} />
        )}
      </div>
    }
  >
    <PropertyList variant="summary">
      <PropertyList.Item
        label={translate('ORCID iD')}
        value={
          profile.orcid_id ? (
            <span
              className="inline-flex items-center gap-1"
              data-testid="orcid-connected"
            >
              <OrcidLogo size={16} />
              <ExternalLink
                url={`https://orcid.org/${profile.orcid_id}`}
                label={profile.orcid_id}
              />
            </span>
          ) : (
            translate('Not connected')
          )
        }
      />
      <PropertyList.Item
        label={translate('Last synced')}
        value={formatDateValue(profile.orcid_last_sync, {
          precision: 'datetime',
        })}
      />
    </PropertyList>
  </SectionCard>
);

const ExpertiseActions = ({
  profile,
  expertise,
  refetch,
}: SectionProps & { expertise: ReviewerExpertise }) => {
  const confirmation = useMemo(
    () => ({
      title: translate('Remove expertise keyword'),
      body: translate('Remove "{keyword}" from your expertise?', {
        keyword: expertise.expertise_keyword,
      }),
    }),
    [expertise.expertise_keyword],
  );
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      nestedReviewerProfileExpertiseDestroy({
        path: {
          reviewer_profile_uuid: profile.uuid,
          uuid: expertise.uuid,
        },
      }),
    successMessage: translate('Expertise keyword has been removed.'),
    errorMessage: translate('Unable to remove expertise keyword.'),
    refetch: async () => {
      await refetch();
    },
    confirmation,
  });
  return (
    <ActionsDropdown row={expertise} size="sm">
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

/** The keywords the call teams match the expert to proposals by. */
export const ExpertiseSection = ({ profile, refetch }: SectionProps) => {
  const { openDialog } = useModal();
  const expertise = profile.expertise_set ?? [];
  const columns = useMemo<Column<ReviewerExpertise>[]>(() => {
    const labels = PROFICIENCY_LABELS();
    return [
      {
        title: translate('Keyword'),
        render: ({ row }) => row.expertise_keyword,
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
              {labels[row.proficiency_level] ?? row.proficiency_level}
            </Badge>
          ) : (
            renderFieldOrDash(null)
          ),
      },
      {
        title: translate('Category'),
        render: ({ row }) => renderFieldOrDash(row.expertise_category_name),
      },
      {
        title: translate('Years of experience'),
        render: ({ row }) => renderFieldOrDash(row.years_experience),
      },
      {
        title: <span className="sr-only">{translate('Actions')}</span>,
        className: 'w-px text-end',
        render: ({ row }) => (
          <ExpertiseActions
            profile={profile}
            expertise={row}
            refetch={refetch}
          />
        ),
      },
    ];
  }, [profile, refetch]);
  return (
    <SectionCard
      id="expertise"
      title={translate('Expertise and keywords')}
      description={translate(
        "The call's managers and panel chairs match you to proposals by these.",
      )}
      actions={
        <BaseButton
          variant="secondary"
          label={translate('Add keyword')}
          iconNode={<PlusCircleIcon weight="bold" />}
          onClick={() =>
            openDialog(ExpertiseFormDialog, {
              resolve: { profile, refetch },
              size: 'sm',
            })
          }
        />
      }
    >
      {expertise.length ? (
        <SimpleTable columns={columns} rows={expertise} />
      ) : (
        <NoResult
          icon={<TagIcon weight="bold" size={24} />}
          title={translate('No keywords found')}
          message={translate('There are no keywords yet.')}
          noAction
        />
      )}
    </SectionCard>
  );
};

const PUBLICATION_COLUMNS = (): Column<ReviewerPublication>[] => [
  { title: translate('Title'), render: ({ row }) => row.title },
  {
    title: translate('Venue'),
    render: ({ row }) => renderFieldOrDash(row.venue),
  },
  { title: translate('Year'), render: ({ row }) => row.publication_year },
  {
    title: translate('DOI'),
    render: ({ row }) =>
      row.doi ? (
        <ExternalLink url={`https://doi.org/${row.doi}`} label={row.doi} />
      ) : (
        renderFieldOrDash(null)
      ),
  },
  {
    title: translate('In matching'),
    render: ({ row }) =>
      row.is_excluded_from_matching
        ? translate('Excluded')
        : translate('Included'),
  },
];

/** The publications on the profile, newest first, and an import from ORCID.
 * Editing one stays in the portal's reviewer profile. */
export const PublicationsSection = ({
  profile,
  refetch,
  portalProfileUrl,
}: SectionProps & { portalProfileUrl: string }) => {
  const publications = useMemo(
    () =>
      [...(profile.publications ?? [])].sort(
        (a, b) => b.publication_year - a.publication_year,
      ),
    [profile.publications],
  );
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      reviewerProfilesImportPublications({
        path: { uuid: profile.uuid },
        body: { source: 'orcid' },
      }),
    successMessage: translate('Publications imported from ORCID.'),
    errorMessage: translate('Unable to import publications.'),
    refetch: async () => {
      await refetch();
    },
  });
  return (
    <SectionCard
      id="publications"
      title={translate('Publications')}
      description={translate('Imported from ORCID or added in the portal.')}
      actions={
        <div className="flex flex-wrap gap-1.5">
          <a
            href={portalProfileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: 'text-primary' })}
          >
            <ArrowSquareOutIcon weight="bold" aria-hidden />
            {translate('Edit them in the portal')}
          </a>
          <BaseButton
            variant="secondary"
            label={translate('Import from ORCID')}
            iconNode={<DownloadSimpleIcon weight="bold" />}
            pending={isPending}
            disabled={!profile.orcid_id}
            disabledReason={translate('Connect ORCID first.')}
            onClick={() => mutate()}
          />
        </div>
      }
    >
      {publications.length ? (
        <SimpleTable columns={PUBLICATION_COLUMNS()} rows={publications} />
      ) : (
        <NoResult
          icon={<BookOpenIcon weight="bold" size={24} />}
          title={translate('No publications found')}
          message={translate('There are no publications yet.')}
          noAction
        />
      )}
    </SectionCard>
  );
};
