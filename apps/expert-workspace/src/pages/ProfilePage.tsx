import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import { CreateProfilePrompt, useReviewerProfile } from 'waldur-proposals';
import { cn, ExternalLink, linkButtonVariants } from 'waldur-ui';

import { portalReviewerProfileUrl } from '../links';
import { AvailabilitySection } from '../profile/AvailabilitySection';
import { DisclosuresSection } from '../profile/DisclosuresSection';
import {
  ExpertiseSection,
  OrcidSection,
  PublicationsSection,
} from '../profile/ProfileSections';
import { useMyDisclosures } from '../profile/queries';

/**
 * What the call's managers and panel chairs pick experts by: the reviewer
 * profile's ORCID, expertise and publications, the conflicts the expert
 * declared, and their availability for the coming cut-offs. The rest of
 * the reviewer profile (affiliations, biography, publishing it) stays in
 * the portal.
 */
export const ProfilePage = () => {
  const { profile, isLoading, error, refetch } = useReviewerProfile();
  const disclosures = useMyDisclosures(profile?.uuid);
  return (
    <Page>
      <PageHeader
        title={translate('Profile & availability')}
        description={translate(
          "What the call's managers and panel chairs pick experts by.",
        )}
        actions={
          <ExternalLink
            url={portalReviewerProfileUrl()}
            label={translate('Full reviewer profile in the portal')}
            className={cn(
              linkButtonVariants(),
              'inline-flex items-center gap-1',
            )}
          />
        }
      />
      <div className="flex flex-col gap-5">
        <AvailabilitySection />
        <QueryState
          query={{ isLoading, isError: Boolean(error), refetch }}
          errorTitle={translate('Could not load your reviewer profile')}
          isEmpty={!profile}
          empty={<CreateProfilePrompt />}
        >
          {() => (
            <div className="flex flex-col gap-5">
              <OrcidSection profile={profile} refetch={refetch} />
              <ExpertiseSection profile={profile} refetch={refetch} />
              <PublicationsSection
                profile={profile}
                refetch={refetch}
                portalProfileUrl={portalReviewerProfileUrl()}
              />
              <DisclosuresSection
                profileUuid={profile.uuid}
                disclosures={disclosures}
              />
            </div>
          )}
        </QueryState>
      </div>
    </Page>
  );
};
