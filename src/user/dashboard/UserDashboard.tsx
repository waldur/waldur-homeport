import {
  SignInIcon,
  BuildingsIcon,
  RocketLaunchIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useEffect, useMemo, useState } from 'react';
import {
  marketplaceGlobalCategoriesRetrieve,
  onboardingVerificationsList,
  userInvitationsList,
} from 'waldur-js-client';

import { StatCardGrid, StatCardGridItem } from 'waldur-ui';

import { fetchResultCount } from '@/core/api';
import { lazyComponent } from '@/core/lazyComponent';
import { isFeatureVisible } from '@/features/connect';
import { CustomerFeatures, UserFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { isExperimentalUiComponentsVisible } from '@/marketplace/utils';
import { useModal } from '@/modal/actions';
import { useMyWorkStats } from '@/proposals/review/useMyWorkStats';
import { router } from '@/router';
import { useUser } from '@/workspace/hooks';

import { UserAffiliationsList } from '../affiliations/UserAffiliationsList';
import { useNewNotificationsStat } from '../notifications/useNewNotificationsStat';

import { DashboardCard } from './DashboardCard';
import { UserPendingActionsList } from './UserPendingActionsList';
import { UserResourcesDialog } from './UserResourcesWidget';

const ActiveInvitationsDialog = lazyComponent(() =>
  import('./ActiveInvitationsDialog').then((m) => ({
    default: m.ActiveInvitationsDialog,
  })),
);

export const UserDashboard: FC = () => {
  const { openDialog } = useModal();
  const user = useUser();
  const workStats = useMyWorkStats();
  const notificationsStat = useNewNotificationsStat();
  const [invitationsCount, setInvitationsCount] = useState<number>(0);
  const [_isLoadingInvitations, setIsLoadingInvitations] =
    useState<boolean>(true);
  const [escalatedVerificationsCount, setEscalatedVerificationsCount] =
    useState<number>(0);
  const [_isLoadingVerifications, setIsLoadingVerifications] =
    useState<boolean>(true);

  // Reuse the same query as sidebar ResourcesMenu for resource counts
  const { data: counters } = useQuery({
    queryKey: ['ResourcesMenu', 'Counters', user?.uuid, undefined, undefined],
    queryFn: () =>
      marketplaceGlobalCategoriesRetrieve({}).then((response) => response.data),
    enabled: !!user,
    refetchOnWindowFocus: false,
  });

  const resourcesCount = useMemo((): number => {
    if (!counters) return 0;
    return Object.values(counters).reduce<number>(
      (acc, count) => acc + (Number(count) || 0),
      0,
    );
  }, [counters]);

  const showOnboardingWidgets = isFeatureVisible(
    CustomerFeatures.show_onboarding,
  );

  useEffect(() => {
    if (!user) return;
    const fetchInvitationsCount = async () => {
      try {
        setIsLoadingInvitations(true);
        const response = await userInvitationsList({
          query: {
            email_exact: user.email,
            state: ['pending', 'project'],
            page_size: 1,
          },
        });
        const invitationCount = fetchResultCount(response);
        setInvitationsCount(invitationCount);
      } catch {
        setInvitationsCount(0);
      } finally {
        setIsLoadingInvitations(false);
      }
    };

    fetchInvitationsCount();
  }, [user?.email]);

  useEffect(() => {
    if (!user || !showOnboardingWidgets) return;
    const fetchEscalatedVerificationsCount = async () => {
      try {
        setIsLoadingVerifications(true);
        const response = await onboardingVerificationsList({
          query: {
            user_uuid: user.uuid,
            status: ['Escalated for manual validation'],
            page_size: 1,
          },
        });
        const count = fetchResultCount(response);
        setEscalatedVerificationsCount(count);
      } catch {
        setEscalatedVerificationsCount(0);
      } finally {
        setIsLoadingVerifications(false);
      }
    };

    fetchEscalatedVerificationsCount();
  }, [user?.uuid, showOnboardingWidgets]);

  if (!user) {
    return null;
  }

  const hasActiveInvitations = invitationsCount > 0;
  const hasEscalatedVerifications = escalatedVerificationsCount > 0;
  const hasResources = resourcesCount > 0;

  const openActiveInvitations = () => {
    openDialog(ActiveInvitationsDialog, {
      size: 'lg',
      resolve: { user },
    });
  };

  const goToOnboardingApplications = () => {
    router.stateService.go('profile.onboarding-applications');
  };

  const openResourcesDialog = () => {
    openDialog(UserResourcesDialog, { resolve: {}, size: 'lg' });
  };

  const showDashboardWidgets = isExperimentalUiComponentsVisible();

  const stats = [
    ...workStats,
    notificationsStat,
    hasResources && {
      label: translate('Your resources'),
      value: resourcesCount,
      icon: <RocketLaunchIcon weight="bold" />,
      onClick: openResourcesDialog,
    },
  ].filter(Boolean) as StatCardGridItem[];

  const showOtherWidgets =
    showDashboardWidgets &&
    (hasActiveInvitations ||
      (showOnboardingWidgets && hasEscalatedVerifications));

  return (
    <>
      {stats.length ? (
        <StatCardGrid
          layout="horizontal"
          stats={stats}
          // A card keeps its third of the row when it is the only one.
          className="sm:grid-cols-2 lg:grid-cols-3"
        />
      ) : null}

      {showOtherWidgets && (
        <div className="grid grid-cols-1 gap-x-5 gap-y-3 mb-4 md:grid-cols-3">
          {showDashboardWidgets && hasActiveInvitations && (
            <div>
              <DashboardCard
                title={translate('Pending invitations')}
                message={translate(
                  'See pending invites sent to your email {email} ({count})',
                  { email: user.email, count: invitationsCount },
                )}
                icon={
                  <SignInIcon
                    size={32}
                    className="text-[var(--fg-white)]"
                    weight="bold"
                  />
                }
                isLoading={false}
                hasItems={true}
                backgroundColor="bg-success"
                onClick={openActiveInvitations}
              />
            </div>
          )}
          {showDashboardWidgets &&
            showOnboardingWidgets &&
            hasEscalatedVerifications && (
              <div>
                <DashboardCard
                  title={translate('Pending onboarding applications')}
                  message={translate(
                    'You have {count} pending organization onboarding application(s)',
                    { count: escalatedVerificationsCount },
                  )}
                  icon={
                    <BuildingsIcon
                      size={32}
                      className="text-[var(--fg-white)]"
                      weight="bold"
                    />
                  }
                  isLoading={false}
                  hasItems={true}
                  backgroundColor="bg-warning"
                  onClick={goToOnboardingApplications}
                />
              </div>
            )}
        </div>
      )}

      {isFeatureVisible(UserFeatures.pending_user_actions) && (
        <div className="mb-4">
          <UserPendingActionsList user={user} />
        </div>
      )}

      <UserAffiliationsList user={user} allowRoleGrant={false} />
    </>
  );
};
