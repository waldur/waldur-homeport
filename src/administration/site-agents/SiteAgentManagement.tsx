import { useMemo } from 'react';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { TableWithTabs } from '@/table/TableWithTabs';
import { useUser } from '@/workspace/hooks';

const tabs = [
  {
    key: 'identities',
    title: translate('Agent identities'),
    component: lazyComponent(() =>
      import('./AgentIdentitiesList').then((module) => ({
        default: module.AgentIdentitiesList,
      })),
    ),
  },
  {
    key: 'services',
    title: translate('Agent services'),
    component: lazyComponent(() =>
      import('./AgentServicesList').then((module) => ({
        default: module.AgentServicesList,
      })),
    ),
  },
  {
    key: 'processors',
    title: translate('Agent processors'),
    component: lazyComponent(() =>
      import('./AgentProcessorsList').then((module) => ({
        default: module.AgentProcessorsList,
      })),
    ),
  },
  {
    key: 'delivery',
    title: translate('Resource delivery'),
    component: lazyComponent(() =>
      import('./DeliveryHealthList').then((module) => ({
        default: module.DeliveryHealthList,
      })),
    ),
  },
];

// Staff only: the tokens belong to service accounts, not to the viewer.
const tokensTab = {
  key: 'tokens',
  title: translate('Agent tokens'),
  component: lazyComponent(() =>
    import('./AgentTokensList').then((module) => ({
      default: module.AgentTokensList,
    })),
  ),
};

export const SiteAgentManagement = () => {
  const isStaff = !!useUser()?.is_staff;
  const visibleTabs = useMemo(
    () => (isStaff ? [...tabs, tokensTab] : tabs),
    [isStaff],
  );
  return (
    <TableWithTabs
      title={translate('Site agents')}
      subtitle={translate(
        'Manage site agent identities, services, and processors for event-based integrations.',
      )}
      tabs={visibleTabs}
      syncWithUrlKey="tab"
    />
  );
};
