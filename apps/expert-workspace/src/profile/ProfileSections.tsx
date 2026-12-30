import {
  BookOpenIcon,
  DownloadSimpleIcon,
  PlusCircleIcon,
  TagIcon,
} from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import {
  ReviewerProfile,
  reviewerProfilesImportPublications,
} from 'waldur-js-client';
import { SectionCard } from 'waldur-layout';
import {
  ConnectOrcidAction,
  DisconnectOrcidAction,
  ExpertiseFormDialog,
  OrcidLogo,
  PublicationFormDialog,
  ReviewerExpertiseList,
  reviewerListKey,
  ReviewerPublicationsList,
  SyncOrcidAction,
} from 'waldur-proposals';
import { useManagedMutation } from 'waldur-shell';
import {
  BaseButton,
  ExternalLink,
  formatDateValue,
  NoResult,
  PropertyList,
  useModal,
} from 'waldur-ui';

interface SectionProps {
  profile: ReviewerProfile;
  refetch: () => void | Promise<unknown>;
}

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

/** The keywords the call teams match the expert to proposals by. */
export const ExpertiseSection = ({
  profile,
}: Pick<SectionProps, 'profile'>) => {
  const { openDialog } = useModal();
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
              resolve: { profile },
              size: 'sm',
            })
          }
        />
      }
    >
      <ReviewerExpertiseList
        profile={profile}
        placeholder={
          <NoResult
            icon={<TagIcon weight="bold" size={24} />}
            title={translate('No keywords found')}
            message={translate('There are no keywords yet.')}
            noAction
          />
        }
      />
    </SectionCard>
  );
};

/** The publications on the profile, newest first, with adding one and an
 * import from ORCID. */
export const PublicationsSection = ({ profile, refetch }: SectionProps) => {
  const { openDialog } = useModal();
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
    invalidateQueries: [{ queryKey: reviewerListKey('publications') }],
  });
  return (
    <SectionCard
      id="publications"
      title={translate('Publications')}
      description={translate('Imported from ORCID or added by you.')}
      actions={
        <div className="flex flex-wrap gap-1.5">
          <BaseButton
            variant="secondary"
            label={translate('Import from ORCID')}
            iconNode={<DownloadSimpleIcon weight="bold" />}
            pending={isPending}
            disabled={!profile.orcid_id}
            disabledReason={translate('Connect ORCID first.')}
            onClick={() => mutate()}
          />
          <BaseButton
            variant="secondary"
            label={translate('Add publication')}
            iconNode={<PlusCircleIcon weight="bold" />}
            onClick={() =>
              openDialog(PublicationFormDialog, {
                resolve: { profile },
                size: 'sm',
              })
            }
          />
        </div>
      }
    >
      <ReviewerPublicationsList
        profile={profile}
        placeholder={
          <NoResult
            icon={<BookOpenIcon weight="bold" size={24} />}
            title={translate('No publications found')}
            message={translate('There are no publications yet.')}
            noAction
          />
        }
      />
    </SectionCard>
  );
};
