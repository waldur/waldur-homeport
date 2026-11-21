import { FC } from 'react';

import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

import { EstimateTab } from './EstimateTab';

export const PlanPage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  return infosystem ? <EstimateTab infosystem={infosystem} /> : null;
};
