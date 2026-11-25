import { FC } from 'react';

import { useCanManageInfosystems } from '../hooks';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

import { AnalysisTab } from './AnalysisTab';

export const ResiliencePage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  const canManage = useCanManageInfosystems(
    infosystem?.customer,
    infosystem?.uuid,
  );
  return infosystem ? (
    <AnalysisTab infosystem={infosystem} canManage={canManage} />
  ) : null;
};
