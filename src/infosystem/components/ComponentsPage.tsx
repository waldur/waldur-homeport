import { FC } from 'react';

import { useCanManageInfosystems } from '../hooks';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

import { ComponentsTab } from './ComponentsTab';

export const ComponentsPage: FC = () => {
  const { data: infosystem, refetch } = useCurrentInfosystem();
  const canManage = useCanManageInfosystems(
    infosystem?.customer,
    infosystem?.uuid,
  );
  return infosystem ? (
    <ComponentsTab
      infosystem={infosystem}
      canManage={canManage}
      onChange={refetch}
    />
  ) : null;
};
