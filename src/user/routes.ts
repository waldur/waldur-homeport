import { UIView } from '@uirouter/react';

import { ENV } from '@/core/config';
import { lazyComponent } from '@/core/lazyComponent';
import { StateDeclaration } from '@/core/types';
import { isFeatureVisible } from '@/features/connect';
import {
  CustomerFeatures,
  MarketplaceFeatures,
  UserFeatures,
} from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { hasSupport } from '@/issues/hooks';
import {
  isCallsSectionVisible,
  isProposalRequestEnabled,
} from '@/marketplace/serviceAccessMode';
import { resourcesSection } from '@/navigation/sidebar/sidebarSection';
import { requestListTitle } from '@/proposals/presentation';
import {
  getUser,
  hasNonProjectPermissions,
  isStaffOrSupport,
  isStaffOrSupportOrImpersonating,
} from '@/workspace/selectors';

import { USER_TOS_MANAGEMENT_STATE } from './constants';
import { arePasskeysEnabled } from './passkeys/utils';
import { canUsePersonalAccessTokens as canUserUsePersonalAccessTokens } from './personal-access-tokens/canUsePersonalAccessTokens';
import { UsersService } from './UsersService';

const canUsePersonalAccessTokens = (state) =>
  canUserUsePersonalAccessTokens(getUser(state));

const isMcpEnabled = () => Boolean(ENV.plugins.WALDUR_CORE.MCP_ENABLED);

const canAccessOrganization = (state) => {
  const hideFromProjectMembers = isFeatureVisible(
    MarketplaceFeatures.hide_organization_information_from_project_members,
  );
  if (!hideFromProjectMembers) {
    return true;
  }
  return hasNonProjectPermissions(state);
};

export const states: StateDeclaration[] = [
  {
    name: 'profile',
    url: '/profile/',
    parent: 'layout',
    abstract: true,
    data: {
      auth: true,
      title: () => UsersService.getCachedUser()?.full_name,
    },
    component: lazyComponent(() =>
      import('./UserDetailsPage').then((module) => ({
        default: module.UserDetailsPage,
      })),
    ),
  },

  {
    name: 'profile-credentials',
    abstract: true,
    parent: 'profile',
    component: UIView,
    url: '',
    redirectTo: 'profile-api-key',
    data: {
      breadcrumb: () => translate('Credentials'),
      priority: 110,
      permissions: [
        (state) =>
          isFeatureVisible(UserFeatures.ssh_keys) ||
          ENV.plugins.WALDUR_CORE.FREEIPA_ENABLED ||
          !isFeatureVisible(UserFeatures.conceal_remote_accounts) ||
          isStaffOrSupportOrImpersonating(state) ||
          !isFeatureVisible(UserFeatures.conceal_api_token) ||
          canUsePersonalAccessTokens(state) ||
          arePasskeysEnabled() ||
          isMcpEnabled(),
      ],
    },
  },

  {
    name: 'profile.details',
    url: '',
    component: lazyComponent(() =>
      import('./dashboard/UserDashboard').then((module) => ({
        default: module.UserDashboard,
      })),
    ),
    data: {
      breadcrumb: () => translate('User dashboard'),
      priority: 100,
    },
  },
  {
    name: 'profile.onboarding-applications',
    url: 'onboarding-applications/',
    component: lazyComponent(() =>
      import('./UserOnboardingVerificationsList').then((module) => ({
        default: module.UserOnboardingVerificationsList,
      })),
    ),
    data: {
      breadcrumb: () => translate('Onboarding applications'),
      feature: CustomerFeatures.show_onboarding,
      priority: 121,
    },
  },
  {
    // One entry replacing `profile.resource-requests` and
    // `profile.proposals`, which sat next to each other both ending in
    // "requests". The page carries a lens switch between the two instead.
    //
    // The permission gate is the union of the two it replaces: the resource
    // view needs somewhere to have requested from (isProposalRequestEnabled),
    // and the request view was previously marketplace-only because calls own
    // the list in the other modes. Keeping the union means the page appears
    // wherever either half used to.
    name: 'profile.requests',
    url: 'requests/',
    component: lazyComponent(() =>
      import('@/proposals/requests/ProfileRequests').then((module) => ({
        default: module.ProfileRequests,
      })),
    ),
    data: {
      breadcrumb: () => requestListTitle(),
      permissions: [
        () => isProposalRequestEnabled() || !isCallsSectionVisible(),
      ],
      priority: 122,
    },
  },
  {
    name: 'profile.verification-details',
    url: 'verifications/:uuid/',
    component: lazyComponent(() =>
      import('./UserOnboardingJustificationDetailsPage').then((module) => ({
        default: module.UserOnboardingJustificationDetailsPage,
      })),
    ),
    data: {
      breadcrumb: () => translate('Verification details'),
      skipBreadcrumb: true,
    },
  },
  // #892 mockup: sample data only.
  {
    name: 'profile.membership-reviews-mockup',
    url: 'membership-reviews/',
    component: lazyComponent(() =>
      import('@/project/membership-review-mockup/MyMembershipReviewsMock').then(
        (module) => ({ default: module.MyMembershipReviewsMock }),
      ),
    ),
    data: {
      breadcrumb: () => translate('Membership reviews'),
    },
  },
  {
    name: 'profile.events',
    url: 'events/',
    component: lazyComponent(() =>
      import('./dashboard/UserEventsWrapper').then((module) => ({
        default: module.UserEventsWrapper,
      })),
    ),
    data: {
      breadcrumb: () => translate('Audit logs'),
      permissions: [
        (state) =>
          !isFeatureVisible(
            MarketplaceFeatures.conceal_audit_log_from_end_users,
          ) || isStaffOrSupport(state),
      ],
    },
  },
  {
    name: 'profile.issues',
    url: 'issues/',
    component: lazyComponent(() =>
      import('@/navigation/header/quick-issue-drawer/UserIssuesTable').then(
        (module) => ({
          default: module.UserIssuesTable,
        }),
      ),
    ),
    data: {
      breadcrumb: () => translate('Support'),
      skipBreadcrumb: true,
      permissions: [hasSupport],
    },
  },
  {
    name: 'profile.feedback',
    url: 'feedback/',
    component: lazyComponent(() =>
      import('@/feedback/mine/MyFeedbackList').then((module) => ({
        default: module.MyFeedbackList,
      })),
    ),
    data: {
      breadcrumb: () => translate('My feedback'),
    },
  },

  {
    name: 'profile-keys',
    url: 'keys/',
    component: lazyComponent(() =>
      import('./keys/MyKeysList').then((module) => ({
        default: module.MyKeysList,
      })),
    ),
    parent: 'profile-credentials',
    data: {
      feature: UserFeatures.ssh_keys,
      breadcrumb: () => translate('SSH keys'),
    },
  },
  {
    name: 'profile.notifications',
    url: 'notifications/',
    component: lazyComponent(() =>
      import('./notifications/MyNotificationsList').then((module) => ({
        default: module.MyNotificationsList,
      })),
    ),
    data: {
      feature: UserFeatures.show_notification_inbox,
      breadcrumb: () => translate('Notifications'),
      priority: 115,
    },
  },
  {
    name: 'profile.notification-rules',
    url: 'notification-rules/',
    component: lazyComponent(() =>
      import('./hooks/HooksList').then((module) => ({
        default: module.HooksList,
      })),
    ),
    data: {
      feature: UserFeatures.notifications,
      breadcrumb: () => translate('Notification rules'),
      priority: 120,
    },
  },
  {
    name: USER_TOS_MANAGEMENT_STATE,
    url: 'tos-management/',
    component: lazyComponent(() =>
      import('./dashboard/UserTosManagement').then((module) => ({
        default: module.UserTosManagementSection,
      })),
    ),
    data: {
      feature: MarketplaceFeatures.display_user_tos,
      breadcrumb: () => translate('ToS management'),
      priority: 130,
    },
  },
  {
    name: 'profile-manage-container',
    url: '',
    parent: 'profile',
    component: lazyComponent(() =>
      import('./PersonalManageContainer').then((module) => ({
        default: module.PersonalManageContainer,
      })),
    ),
    abstract: true,
  },
  {
    name: 'profile-manage',
    url: 'manage/?tab&section',
    parent: 'profile-manage-container',
    params: {
      tab: { dynamic: true },
      section: { dynamic: true },
    },
    component: lazyComponent(() =>
      import('./UserManage').then((module) => ({ default: module.UserManage })),
    ),
    data: {
      breadcrumb: () => translate('Settings'),
      skipBreadcrumb: true,
    },
  },
  {
    name: 'profile-freeipa',
    url: 'freeipa-account/',
    component: lazyComponent(() =>
      import('@/freeipa/FreeIPAAccount').then((module) => ({
        default: module.FreeIpaAccount,
      })),
    ),
    parent: 'profile-credentials',
    data: {
      breadcrumb: () => translate('FreeIPA account'),
      permissions: [() => ENV.plugins.WALDUR_CORE.FREEIPA_ENABLED],
    },
  },
  {
    name: 'profile-remote-accounts',
    url: 'remote-accounts/',
    params: { filterState: null, filterAttention: false },
    component: lazyComponent(() =>
      import('./UserOfferingList').then((module) => ({
        default: module.UserOfferingList,
      })),
    ),
    parent: 'profile-credentials',
    data: {
      breadcrumb: () => translate('Remote accounts'),
      permissions: [
        (state) =>
          !isFeatureVisible(UserFeatures.conceal_remote_accounts) ||
          isStaffOrSupport(state),
      ],
    },
  },
  {
    name: 'profile.permission-requests',
    url: 'permission-requests/',
    component: lazyComponent(() =>
      import('./UserPermissionRequestsList').then((module) => ({
        default: module.UserPermissionRequestsList,
      })),
    ),
    data: {
      breadcrumb: () => translate('Permission requests'),
      permissions: [
        (state) =>
          !isFeatureVisible(UserFeatures.conceal_permission_requests) ||
          isStaffOrSupport(state),
      ],
      priority: 130,
    },
  },
  {
    name: 'profile-api-key',
    url: 'api-key/',
    component: lazyComponent(() =>
      import('./api-key/UserApiKey').then((module) => ({
        default: module.UserApiKey,
      })),
    ),
    parent: 'profile-credentials',
    data: {
      breadcrumb: () => translate('API token'),
      permissions: [
        (state) =>
          !isFeatureVisible(UserFeatures.conceal_api_token) ||
          isStaffOrSupportOrImpersonating(state),
      ],
    },
  },
  {
    // Deliberately not under profile-credentials: this is an interstitial the
    // transition hook forces users onto, not a tab they browse to.
    name: 'profile-passkeys-required',
    url: '/passkey-required/',
    component: lazyComponent(() =>
      import('./passkeys/PasskeyEnrollmentRequired').then((module) => ({
        default: module.PasskeyEnrollmentRequired,
      })),
    ),
    data: {
      breadcrumb: () => translate('Passkey required'),
      permissions: [() => arePasskeysEnabled()],
    },
  },
  {
    name: 'profile-passkeys',
    url: 'passkeys/',
    component: lazyComponent(() =>
      import('./passkeys/PasskeysList').then((module) => ({
        default: module.PasskeysList,
      })),
    ),
    parent: 'profile-credentials',
    data: {
      breadcrumb: () => translate('Passkeys'),
      permissions: [() => arePasskeysEnabled()],
    },
  },
  {
    name: 'profile-personal-access-tokens',
    url: 'personal-access-tokens/',
    component: lazyComponent(() =>
      import('./personal-access-tokens/PersonalAccessTokensList').then(
        (module) => ({
          default: module.PersonalAccessTokensList,
        }),
      ),
    ),
    parent: 'profile-credentials',
    data: {
      breadcrumb: () => translate('Personal access tokens'),
      permissions: [canUsePersonalAccessTokens],
    },
  },
  {
    name: 'profile-connected-apps',
    url: 'connected-apps/',
    component: lazyComponent(() =>
      import('./connected-apps/ConnectedAppsList').then((module) => ({
        default: module.ConnectedAppsList,
      })),
    ),
    parent: 'profile-credentials',
    data: {
      breadcrumb: () => translate('Connected apps'),
      permissions: [isMcpEnabled],
    },
  },

  {
    name: 'projects',
    url: '/projects/',
    component: lazyComponent(() =>
      import('@/user/affiliations/ProjectsList').then((module) => ({
        default: module.ProjectsList,
      })),
    ),
    parent: 'layout',
  },
  {
    name: 'organizations',
    url: '/organizations/',
    component: lazyComponent(() =>
      import('@/user/affiliations/OrganizationsList').then((module) => ({
        default: module.OrganizationsList,
      })),
    ),
    parent: 'layout',
    data: {
      permissions: [canAccessOrganization],
    },
  },
  {
    name: 'organizations-create',
    url: '/organizations/create/',
    component: lazyComponent(() =>
      import('./organization-create/OrganizationCreatePage').then((module) => ({
        default: module.OrganizationCreatePage,
      })),
    ),
    parent: 'layout',
    data: {
      auth: true,
      breadcrumb: () => translate('Create organization'),
      feature: CustomerFeatures.show_onboarding,
      permissions: [canAccessOrganization],
    },
  },
  {
    name: 'user-email-change',
    url: '/user_email_change/:token/',
    component: lazyComponent(() =>
      import('./support/UserEmailChangeCallback').then((module) => ({
        default: module.UserEmailChangeCallback,
      })),
    ),
  },
  {
    name: 'category-resources',
    url: '/resources/:category_uuid/?organization&project',
    component: lazyComponent(() =>
      import('@/marketplace/resources/list/CategoryResourcesContainer').then(
        (module) => ({ default: module.CategoryResourcesContainer }),
      ),
    ),
    parent: 'layout',
    data: resourcesSection,
  },
  {
    name: 'all-resources',
    url: '/all-resources/?organization&project',
    component: lazyComponent(() =>
      import('@/marketplace/resources/list/AllResourcesList').then(
        (module) => ({ default: module.AllResourcesList }),
      ),
    ),
    parent: 'layout',
    data: resourcesSection,
  },
];
