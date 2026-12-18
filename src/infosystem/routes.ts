import { UIView } from '@uirouter/react';

import { lazyComponent } from '@/core/lazyComponent';
import { StateDeclaration } from '@/core/types';
import { isFeatureVisible } from '@/features/connect';
import { InfosystemFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';

import { isCostsAppOffered, isResilienceAppOffered } from './appAccess';
import { isCostEstimationVisible } from './features';
import { canUpdateCurrentInfosystems } from './permissions';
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
    // an infosystem's uuid. Creating is a dialog on the list now; old links
    // land on the list.
    name: 'infosystems-create',
    url: '/infosystems/create/?customer',
    parent: 'layout',
    // Never drawn: the redirect leaves before the state is entered.
    component: UIView,
    redirectTo: 'infosystems',
    data: {
      auth: true,
      feature: InfosystemFeatures.enabled,
      title: () => translate('Infosystems'),
    },
  },

  {
    // The price calculator, in the Costs and planning app now: links to it
    // go on there. Before the infosystem's page, whose URL would take
    // "calculator" for a uuid.
    name: 'infosystems-calculator',
    url: '/infosystems/calculator/?template&customer',
    parent: 'layout',
    component: lazyComponent(() =>
      import('./microApps').then((module) => ({
        default: module.CalculatorRedirect,
      })),
    ),
    data: {
      auth: true,
      feature: InfosystemFeatures.cost_estimation,
      title: () => translate('Price calculator'),
      permissions: [isCostsAppOffered],
    },
  },

  {
    // An infosystem as it is registered, with its environments: a workspace
    // of its own, as an environment's is.
    name: 'infosystem-system',
    url: '/infosystems/:uuid/',
    abstract: true,
    parent: 'layout',
    component: lazyComponent(() =>
      import('./system/SystemContainer').then((module) => ({
        default: module.SystemContainer,
      })),
    ),
    data: {
      auth: true,
      feature: InfosystemFeatures.enabled,
      title: () => translate('Infosystem'),
    },
  },
  {
    name: 'infosystem-system.dashboard',
    url: '',
    component: lazyComponent(() =>
      import('./system/SystemDashboard').then((module) => ({
        default: module.SystemDashboard,
      })),
    ),
    data: {
      breadcrumb: () => translate('Dashboard'),
      priority: 100,
    },
  },
  {
    name: 'infosystem-system.environments',
    url: 'environments/',
    component: lazyComponent(() =>
      import('./system/SystemEnvironments').then((module) => ({
        default: module.SystemEnvironments,
      })),
    ),
    data: {
      breadcrumb: () => translate('Environments'),
      priority: 110,
    },
  },
  {
    name: 'infosystem-system.manage',
    // The tab of the Edit view: General or Remove.
    url: 'manage/?tab',
    params: { tab: { dynamic: true } },
    component: lazyComponent(() =>
      import('./system/SystemManage').then((module) => ({
        default: module.SystemManage,
      })),
    ),
    data: {
      breadcrumb: () => translate('Edit'),
      // Opened from the View / Edit switch above the header, not a tab.
      skipBreadcrumb: true,
      hideHeaderMenu: true,
    },
  },

  {
    // The workspace of one environment of an infosystem. The state keeps
    // its name and its infosystem_uuid parameter, which is the
    // environment's uuid.
    name: 'infosystem',
    url: '/infosystem-environments/:infosystem_uuid/',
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
      import('./microApps').then((module) => ({
        default: module.ResilienceRedirect,
      })),
    ),
    data: {
      breadcrumb: () => translate('Resilience'),
      priority: 120,
      feature: InfosystemFeatures.resilience,
      permissions: [isResilienceAppOffered],
    },
  },
  {
    name: 'infosystem.dr',
    // The open tab: protection, operations, validations, recovery or
    // packages (an old `preflight` link lands on recovery); on the Recovery
    // tab, the operation whose steps are shown; `operation` opens the
    // details of one operation.
    url: 'disaster-recovery/?tab&steps_tab&operation',
    params: {
      tab: { dynamic: true },
      steps_tab: { dynamic: true },
      operation: { dynamic: true },
    },
    component: lazyComponent(() =>
      import('./microApps').then((module) => ({
        default: module.DrRedirect,
      })),
    ),
    data: {
      breadcrumb: () => translate('Disaster recovery'),
      priority: 140,
      feature: InfosystemFeatures.disaster_recovery,
      permissions: [isResilienceAppOffered],
    },
  },
  {
    name: 'infosystem.events',
    url: 'audit-log/',
    component: lazyComponent(() =>
      import('./events/InfosystemAuditLog').then((module) => ({
        default: module.InfosystemAuditLog,
      })),
    ),
    data: {
      // Whoever sees the infosystem sees what happened to it.
      breadcrumb: () => translate('Audit log'),
      priority: 150,
    },
  },
  {
    // The Plan tab opens the Costs and planning app.
    name: 'infosystem.plan',
    url: 'plan/',
    component: lazyComponent(() =>
      import('./microApps').then((module) => ({
        default: module.PlanRedirect,
      })),
    ),
    data: {
      breadcrumb: () => translate('Plan'),
      priority: 130,
      feature: InfosystemFeatures.cost_estimation,
      // The backend switches the estimation off while prices are concealed.
      permissions: [isCostsAppOffered, isCostEstimationVisible],
    },
  },
  {
    // A page of its own, not a tab: the wizard behind the Plan tab.
    name: 'infosystem.plan-new',
    url: 'plan/new/?step',
    params: { step: { dynamic: true, value: null, squash: true } },
    component: lazyComponent(() =>
      import('./microApps').then((module) => ({
        default: module.PlanWizardRedirect,
      })),
    ),
    data: {
      breadcrumb: () => translate('Plan a change'),
      skipBreadcrumb: true,
      // A full-page flow: neither the infosystem's header nor its tabs.
      skipHero: true,
      feature: InfosystemFeatures.cost_estimation,
      permissions: [isCostsAppOffered, isCostEstimationVisible],
      hideHeaderMenu: true,
    },
  },
  {
    // Discovering components is a dialog on the Components tab now; old
    // links land there.
    name: 'infosystem.discover',
    url: 'discover/',
    component: UIView,
    redirectTo: (transition) => ({
      state: 'infosystem.components',
      params: { infosystem_uuid: transition.params().infosystem_uuid },
    }),
    data: {
      breadcrumb: () => translate('Components'),
      skipBreadcrumb: true,
    },
  },
  {
    name: 'infosystem.manage',
    // The tab of the Edit view: General, Team or Remove; Team's own
    // sub-tab, members or invitations.
    url: 'manage/?tab&team_tab',
    params: { tab: { dynamic: true }, team_tab: { dynamic: true } },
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
    // Where the organization's DR packages are stored and its restores
    // land, shared by the DR policies of its infosystems.
    name: 'organization-disaster-recovery',
    url: 'disaster-recovery/',
    parent: 'organization',
    component: lazyComponent(() =>
      import('./microApps').then((module) => ({
        default: module.DrSettingsRedirect,
      })),
    ),
    data: {
      feature: InfosystemFeatures.disaster_recovery,
      breadcrumb: () => translate('Disaster recovery'),
      priority: 116,
      // Only who changes the organization's infosystems sets them up; the
      // infosystems module must be on as well.
      permissions: [
        isResilienceAppOffered,
        () => isFeatureVisible(InfosystemFeatures.enabled),
        canUpdateCurrentInfosystems,
      ],
    },
  },
  {
    // The infosystems a project is part of: its own, and those of the
    // organization holding one of its resources.
    name: 'project.infosystems',
    url: 'infosystems/',
    component: lazyComponent(() =>
      import('./ProjectInfosystemsList').then((module) => ({
        default: module.ProjectInfosystemsList,
      })),
    ),
    data: {
      feature: InfosystemFeatures.enabled,
      breadcrumb: () => translate('Infosystems'),
      priority: 115,
    },
  },
  {
    // Creating is a dialog on the list now; old links land on the list.
    name: 'organization-infosystem-create',
    url: 'infosystems/create/',
    parent: 'organization',
    component: UIView,
    redirectTo: (transition) => ({
      state: 'organization-infosystems',
      params: { uuid: transition.params().uuid },
    }),
    data: {
      feature: InfosystemFeatures.enabled,
      breadcrumb: () => translate('Infosystems'),
      skipBreadcrumb: true,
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
