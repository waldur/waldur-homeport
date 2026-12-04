import {
  AppWindowIcon,
  ArrowsSplitIcon,
  ChartLineIcon,
  CubeIcon,
  DatabaseIcon,
  GlobeIcon,
  KeyIcon,
  LightningIcon,
  StackIcon,
} from '@phosphor-icons/react';
import { FC } from 'react';

/** The icon of a component's role on its topology card. */
export const RoleIcon: FC<{ role?: string; className?: string }> = ({
  role,
  className,
}) => {
  const props = { weight: 'bold' as const, className, 'aria-hidden': true };
  switch (role) {
    case 'application':
      return <AppWindowIcon {...props} weight="bold" />;
    case 'web':
      return <GlobeIcon {...props} weight="bold" />;
    case 'access':
      return <KeyIcon {...props} weight="bold" />;
    case 'database':
      return <DatabaseIcon {...props} weight="bold" />;
    case 'cache':
      return <LightningIcon {...props} weight="bold" />;
    case 'queue':
      return <StackIcon {...props} weight="bold" />;
    case 'load-balancer':
      return <ArrowsSplitIcon {...props} weight="bold" />;
    case 'monitoring':
      return <ChartLineIcon {...props} weight="bold" />;
    default:
      return <CubeIcon {...props} weight="bold" />;
  }
};
