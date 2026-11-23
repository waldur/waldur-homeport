import { UIView } from '@uirouter/react';

import { lazyComponent } from '@/core/lazyComponent';
import { StateDeclaration } from '@/core/types';
import { InfosystemFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';

import {
  canCreateCurrentInfosystems,
  canUpdateCurrentInfosystems,
} from './permissions';
import { loadInfosystem } from './resolve';

/**
 * Where a link to the old details page (`?tab=…`) lands in the workspace:
 * its Bindings tab is part of Components now, Analysis is Resilience and
 * Estimate is Plan.
 */
export const LEGACY_TAB_STATES: Record<string, string> = {
  components: 'infosystem.components',
  bindings: 'infosystem.components',
  analysis: 'infosystem.resilience',
  estimate: 'infosystem.plan',
};

export const states: StateDeclaration[] = [
  {
    name: 'infosystems',
    url: '/infosystems/',
    parent: 'layout',
    component: lazyComponent(() =>
      import('./InfosystemsGlobalList').then((module) => ({
        default: module.InfosystemsGlobalList,
      })),
    ),
    data: {
      auth: true,
      feature: InfosystemFeatures.enabled,
    },
  },

  {
    // Before the infosystem's own pages, whose URL would take "create" for
    // an infosystem's uuid.
    name: 'infosystems-create',
    url: '/infosystems/create/?customer',
    parent: 'layout',
    component: lazyComponent(() =>
      import('./create/InfosystemCreatePage').then((module) => ({
        default: module.InfosystemCreatePage,
      })),
    ),
    data: {
      auth: true,
      feature: InfosystemFeatures.enabled,
      title: () => translate('Create infosystem'),
      // A full-page flow: no page tabs.
      hideHeaderMenu: true,
    },
  },

  {
    name: 'infosystem',
    url: '/infosystems/:infosystem_uuid/',
    abstract: true,
    parent: 'layout',
    component: lazyComponent(() =>
      import('./workspace/InfosystemContainer').then((module) => ({
        default: module.InfosystemContainer,
      })),
    ),
    data: {
      auth: true,
      feature: InfosystemFeatures.enabled,
      title: () => translate('Infosystem'),
    },
    resolve: [
      {
        // Not "infosystem": UIView hands every resolve to the component as a
        // prop of the same name, and this one resolves to nothing.
        token: 'infosystemLoaded',
        deps: ['$transition$'],
        resolveFn: loadInfosystem,
      },
    ],
  },
  {
    name: 'infosystem.dashboard',
    url: '',
    component: lazyComponent(() =>
      import('./workspace/InfosystemDashboard').then((module) => ({
        default: module.InfosystemDashboard,
      })),
    ),
    data: {
      breadcrumb: () => translate('Dashboard'),
      priority: 100,
    },
  },
  {
    name: 'infosystem.components',
    url: 'components/',
    component: lazyComponent(() =>
      import('./components/ComponentsPage').then((module) => ({
        default: module.ComponentsPage,
      })),
    ),
    data: {
      breadcrumb: () => translate('Components'),
      priority: 110,
    },
  },
  {
    name: 'infosystem.topology',
    url: 'topology/',
    component: lazyComponent(() =>
      import('./topology/TopologyPage').then((module) => ({
        default: module.TopologyPage,
      })),
    ),
    data: {
      breadcrumb: () => translate('Topology'),
      priority: 115,
    },
  },
  {
    name: 'infosystem.resilience',
    url: 'resilience/',
    component: lazyComponent(() =>
      import('./analysis/ResiliencePage').then((module) => ({
        default: module.ResiliencePage,
      })),
    ),
    data: {
      breadcrumb: () => translate('Resilience'),
      priority: 120,
    },
  },
  {
    name: 'infosystem.plan',
    url: 'plan/',
    component: lazyComponent(() =>
      import('./estimate/PlanPage').then((module) => ({
        default: module.PlanPage,
      })),
    ),
    data: {
      breadcrumb: () => translate('Plan'),
      priority: 130,
    },
  },
  {
    // A page of its own, not a tab: the wizard behind the Plan tab.
    name: 'infosystem.plan-new',
    url: 'plan/new/?step',
    params: { step: { dynamic: true, value: null, squash: true } },
    component: lazyComponent(() =>
      import('./estimate/PlanWizard').then((module) => ({
        default: module.PlanWizardPage,
      })),
    ),
    data: {
      breadcrumb: () => translate('Plan a change'),
      skipBreadcrumb: true,
      // A full-page flow: neither the infosystem's header nor its tabs.
      skipHero: true,
      hideHeaderMenu: true,
    },
  },
  {
    name: 'infosystem.manage',
    url: 'manage/',
    component: lazyComponent(() =>
      import('./workspace/InfosystemManage').then((module) => ({
        default: module.InfosystemManage,
      })),
    ),
    data: {
      breadcrumb: () => translate('Edit'),
      // The Edit view, opened from the View / Edit switch above the header
      // as a project's is: not one of View's page tabs, and none of them
      // shown on it. The URL stays manage/, so old links still land here.
      skipBreadcrumb: true,
      hideHeaderMenu: true,
      // The organization is made current by the workspace's resolve. Only
      // a role on it counts: a project member sees the infosystem, but may
      // not change it.
      permissions: [canUpdateCurrentInfosystems],
    },
  },

  {
    name: 'organization-infosystems',
    url: 'infosystems/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./InfosystemsList').then((module) => ({
        default: module.InfosystemsList,
      })),
    ),
    data: {
      feature: InfosystemFeatures.enabled,
      breadcrumb: () => translate('Infosystems'),
      priority: 115,
    },
  },
  {
    name: 'organization-infosystem-create',
    url: 'infosystems/create/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./create/InfosystemCreatePage').then((module) => ({
        default: module.InfosystemCreatePage,
      })),
    ),
    data: {
      feature: InfosystemFeatures.enabled,
      breadcrumb: () => translate('Create infosystem'),
      // A full-page flow, not one of the organization's tabs: neither the
      // organization's header nor its page tabs.
      skipBreadcrumb: true,
      skipHero: true,
      hideHeaderMenu: true,
      permissions: [canCreateCurrentInfosystems],
    },
  },
  {
    // The details page used to live under the organization; its links lead
    // to the matching page of the workspace.
    name: 'organization-infosystem-details',
    url: 'infosystems/:infosystem_uuid/?tab',
    params: { tab: { dynamic: true } },
    parent: 'organization',
    // Never drawn: the redirect leaves before the state is entered.
    component: UIView,
    redirectTo: (transition) => {
      const params = transition.params();
      return {
        state: LEGACY_TAB_STATES[params.tab] || 'infosystem.dashboard',
        params: { infosystem_uuid: params.infosystem_uuid },
      };
    },
    data: {
      feature: InfosystemFeatures.enabled,
      breadcrumb: () => translate('Infosystem'),
      skipBreadcrumb: true,
    },
  },
];
