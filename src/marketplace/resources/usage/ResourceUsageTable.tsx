import { FunctionComponent } from 'react';
import { OfferingComponent, ProjectUser, Resource } from 'waldur-js-client';

import { translate } from '@/i18n';
import { TableWithTabs } from '@/table/TableWithTabs';

import { useResourceUsageTabs } from './utils';

interface ResourceUsageTableProps {
  offeringComponent: Pick<
    OfferingComponent,
    'billing_type' | 'name' | 'type' | 'measured_unit' | 'factor'
  >;
  resource: Pick<Resource, 'name'>;
  offeringType?: string;
  users?: Pick<ProjectUser, 'offering_user_username'>[];
}

export const ResourceUsageTable: FunctionComponent<ResourceUsageTableProps> = ({
  offeringComponent,
  resource,
  offeringType,
  users,
}) => {
  // Total usages are the whole resource's, so they are left out while the
  // history is narrowed to some users.
  const tabs = useResourceUsageTabs(users?.length > 0);

  return (
    <TableWithTabs
      tabs={tabs}
      title={translate('Resource usage')}
      data={{
        offeringComponent,
        resource,
        offeringType,
        users,
      }}
    />
  );
};
