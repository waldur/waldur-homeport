import { TreeStructureIcon } from '@phosphor-icons/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { FC } from 'react';

import { isFeatureVisible } from '@/features/connect';
import { InfosystemFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';

import { isDescendantOf } from '../useTabs';

import { MenuItem } from './MenuItem';

interface InfosystemsListMenuProps {
  disabled?: boolean;
  disabledTooltip?: string;
}

/** The sidebar's way into infosystems, shown only while the feature is on. */
export const InfosystemsListMenu: FC<InfosystemsListMenuProps> = ({
  disabled,
  disabledTooltip,
}) => {
  const { state } = useCurrentStateAndParams();
  if (!isFeatureVisible(InfosystemFeatures.enabled)) {
    return null;
  }
  return (
    <MenuItem
      title={translate('Infosystems')}
      state="infosystems"
      activeState={
        isDescendantOf('infosystem', state) ||
        isDescendantOf('infosystem-system', state) ||
        state.name === 'infosystems-calculator'
          ? state.name
          : undefined
      }
      icon={<TreeStructureIcon weight="bold" />}
      disabled={disabled}
      disabledTooltip={disabledTooltip}
    />
  );
};
