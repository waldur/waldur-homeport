import { FC } from 'react';

import { useCanManageInfosystems, useCurrentInfosystem } from '../session';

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
