import { DesktopTowerIcon, HardDrivesIcon } from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC, ReactNode } from 'react';

import { translate } from '@/i18n';
import { useSubresourceOffering } from '@/marketplace/resources/actions/useSubresourceOffering';
import { INSTANCE_TYPE, VOLUME_TYPE } from '@/openstack/constants';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermissionOnAnyScope } from '@/permissions/hasPermission';
import { ActionItem } from '@/resource/actions/ActionItem';
import { validateState } from '@/resource/actions/base';
import { useValidators } from '@/resource/actions/useValidators';
import { useUser } from '@/workspace/hooks';

const validators = [validateState('OK')];

interface TenantActionProps {
  resource;
}

const CreateSubresourceAction: FC<
  TenantActionProps & {
    offeringType: string;
    title: string;
    iconNode: ReactNode;
  }
> = ({ resource, offeringType, title, iconNode }) => {
  const router = useRouter();
  const user = useUser();
  const { tooltip, disabled } = useValidators(validators, resource);
  const { canOrder, offeringUuid } = useSubresourceOffering(
    resource,
    offeringType,
  );

  if (
    !canOrder ||
    !offeringUuid ||
    !hasPermissionOnAnyScope(user, PermissionEnum.CREATE_ORDER)
  ) {
    return null;
  }

  return (
    <ActionItem
      title={title}
      iconNode={iconNode}
      action={() =>
        router.stateService.go('marketplace-offering-public', {
          offering_uuid: offeringUuid,
        })
      }
      disabled={disabled}
      tooltip={tooltip}
      important
    />
  );
};

export const CreateInstanceAction: FC<TenantActionProps> = ({ resource }) => (
  <CreateSubresourceAction
    resource={resource}
    offeringType={INSTANCE_TYPE}
    title={translate('Create VM')}
    iconNode={<DesktopTowerIcon weight="bold" />}
  />
);

export const CreateVolumeAction: FC<TenantActionProps> = ({ resource }) => (
  <CreateSubresourceAction
    resource={resource}
    offeringType={VOLUME_TYPE}
    title={translate('Create volume')}
    iconNode={<HardDrivesIcon weight="bold" />}
  />
);
