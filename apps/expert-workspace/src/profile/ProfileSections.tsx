import {
  BookOpenTextIcon,
  DownloadSimpleIcon,
  LightbulbIcon,
  PlusCircleIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useMemo } from 'react';
import { formatDateTime, translate } from 'waldur-i18n-runtime';
import {
  nestedReviewerProfileExpertiseDestroy,
  ReviewerExpertise,
  ReviewerProfile,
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
import { Badge, BaseButton, ExternalLink, NoResult, useModal } from 'waldur-ui';

interface SectionProps {
  profile: ReviewerProfile;
  refetch: () => void | Promise<unknown>;
}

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
    {profile.orcid_id ? (
      <div className="flex flex-col gap-0.5" data-testid="orcid-connected">
        <span className="inline-flex items-center gap-1">
          <OrcidLogo size={16} />
          <ExternalLink
            url={`https://orcid.org/${profile.orcid_id}`}
            label={profile.orcid_id}
          />
        </span>
        {profile.orcid_last_sync ? (
          <span className="text-sm text-tertiary">
            {translate('Synced {date}', {
              date: formatDateTime(profile.orcid_last_sync),
            })}
          </span>
        ) : null}
      </div>
    ) : (
      <span className="text-tertiary">{translate('Not connected')}</span>
    )}
  </SectionCard>
);

const RemoveExpertiseButton = ({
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
    <BaseButton
      size="sm"
      variant="text-secondary"
      tooltip={translate('Remove')}
      aria-label={translate('Remove {keyword}', {
        keyword: expertise.expertise_keyword,
      })}
      pending={isPending}
      onClick={() => mutate()}
      iconNode={<TrashIcon weight="bold" />}
    />
  );
};

/** The keywords the call teams match the expert to proposals by. */
export const ExpertiseSection = ({ profile, refetch }: SectionProps) => {
  const { openDialog } = useModal();
  const labels = useMemo(PROFICIENCY_LABELS, []);
  const expertise = profile.expertise_set ?? [];
  return (
    <SectionCard
      id="expertise"
      title={translate('Expertise and keywords')}
      description={translate(
        "The call's managers and panel chairs match you to proposals by these.",
      )}
      actions={
        <BaseButton
          size="sm"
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
        <ul className="m-0 flex list-none flex-col p-0">
          {expertise.map((item) => (
            <li
              key={item.uuid}
              data-testid="expertise-row"
              className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-2 last:border-b-0"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="text-primary">{item.expertise_keyword}</span>
                {item.proficiency_level ? (
                  <Badge variant="neutral" shape="pill">
                    {labels[item.proficiency_level] ?? item.proficiency_level}
                  </Badge>
                ) : null}
                {item.expertise_category_name ? (
                  <span className="text-sm text-tertiary">
                    {item.expertise_category_name}
                  </span>
                ) : null}
                {item.years_experience != null ? (
                  <span className="text-sm text-tertiary">
                    {translate('{years} years', {
                      years: item.years_experience,
                    })}
                  </span>
                ) : null}
              </div>
              <RemoveExpertiseButton
                profile={profile}
                expertise={item}
                refetch={refetch}
              />
            </li>
          ))}
        </ul>
      ) : (
        <NoResult
          icon={<LightbulbIcon weight="bold" size={24} />}
          title={translate('No expertise yet')}
          message={translate(
            'Add the keywords of your fields, or connect ORCID to bring them in.',
          )}
          noAction
        />
      )}
    </SectionCard>
  );
};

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
      description={
        <>
          {translate('Imported from ORCID or added in the portal.')}{' '}
          <ExternalLink
            url={portalProfileUrl}
            label={translate('Edit them in the portal')}
          />
        </>
      }
      actions={
        <BaseButton
          size="sm"
          variant="secondary"
          label={translate('Import from ORCID')}
          iconNode={<DownloadSimpleIcon weight="bold" />}
          pending={isPending}
          disabled={!profile.orcid_id}
          disabledReason={translate('Connect ORCID first.')}
          onClick={() => mutate()}
        />
      }
    >
      {publications.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {publications.map((publication) => (
            <li
              key={publication.uuid}
              data-testid="publication-row"
              className="flex flex-col gap-0.5 border-b border-divider py-2 last:border-b-0"
            >
              <span className="text-primary">{publication.title}</span>
              <span className="text-sm text-tertiary">
                {[publication.venue, publication.publication_year]
                  .filter(Boolean)
                  .join(' · ')}
                {publication.is_excluded_from_matching
                  ? ` · ${translate('excluded from matching')}`
                  : ''}
              </span>
              {publication.doi ? (
                <ExternalLink
                  url={`https://doi.org/${publication.doi}`}
                  label={`DOI ${publication.doi}`}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <NoResult
          icon={<BookOpenTextIcon weight="bold" size={24} />}
          title={translate('No publications yet')}
          message={translate('Connect ORCID and import them.')}
          noAction
        />
      )}
    </SectionCard>
  );
};
