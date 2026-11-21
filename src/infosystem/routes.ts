import { lazyComponent } from '@/core/lazyComponent';
import { StateDeclaration } from '@/core/types';
import { InfosystemFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';

export const states: StateDeclaration[] = [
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
    name: 'organization-infosystem-details',
    url: 'infosystems/:infosystem_uuid/?tab',
    parent: 'organization',
    params: {
      tab: { dynamic: true },
    },
    component: lazyComponent(() =>
      import('./InfosystemDetails').then((module) => ({
        default: module.InfosystemDetails,
      })),
    ),
    data: {
      feature: InfosystemFeatures.enabled,
      breadcrumb: () => translate('Infosystem'),
      // A detail page needs an infosystem, so it is never a tab.
      skipBreadcrumb: true,
    },
  },
];
