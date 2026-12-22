import { FunctionComponent, useMemo } from 'react';
import {
  ComponentUsage,
  ComponentUserUsage,
  OfferingComponent,
  Resource,
} from 'waldur-js-client';

import { generateColors } from 'waldur-design-tokens';

import { ResourceMetaInfo } from '@/marketplace/resources/usage/ResourceMetaInfo';
import { ResourceUsageTabs } from '@/marketplace/resources/usage/ResourceUsageTabs';

import { filterUsagesByUsers } from './utils';

interface ResourceUsageTabsContainerProps {
  resource: Pick<
    Resource,
    'name' | 'uuid' | 'customer_name' | 'project_name' | 'backend_id'
  > &
    Partial<Pick<Resource, 'current_usages' | 'limits'>>;
  data: {
    components: OfferingComponent[];
    usages: Pick<ComponentUsage, 'billing_period' | 'type' | 'usage'>[];
    userUsages: Pick<
      ComponentUserUsage,
      'username' | 'component_type' | 'billing_period'
    >[];
    offeringType?: string;
  };
  months?: number;
  hideHeader?: boolean;
  displayMode?: 'chart' | 'table';
  users?: any[];
}

export const ResourceUsageTabsContainer: FunctionComponent<
  ResourceUsageTabsContainerProps
> = ({ resource, data, months, hideHeader, displayMode, users }) => {
  const { usages, userUsages } = useMemo(() => {
    const filtered = filterUsagesByUsers(data.usages, data.userUsages, users);
    return {
      usages: filtered.usages,
      userUsages: [...(filtered.userUsages || [])].sort((a, b) =>
        a.username.localeCompare(b.username),
      ),
    };
  }, [data, users]);

  return (
    <>
      {!hideHeader && <ResourceMetaInfo resource={resource} />}
      <ResourceUsageTabs
        resource={resource}
        components={data.components}
        usages={usages}
        userUsages={userUsages}
        months={months}
        offeringType={data.offeringType}
        // The resource's current usage is not the selected users'.
        currentUsages={users?.length ? undefined : resource.current_usages}
        currentLimits={resource.limits}
        colors={generateColors(data.components.length, {
          colorStart: 0.25,
          colorEnd: 0.65,
          useEndAsStart: true,
        })}
        displayMode={displayMode}
        users={users}
      />
    </>
  );
};
