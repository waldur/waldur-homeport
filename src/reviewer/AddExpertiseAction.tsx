import { LightbulbIcon } from '@phosphor-icons/react';
import { ReviewerProfile } from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { ActionItem } from '@/resource/actions/ActionItem';

const ExpertiseFormDialog = lazyComponent(() =>
  import('./ExpertiseFormDialog').then((module) => ({
    default: module.ExpertiseFormDialog,
  })),
);

interface AddExpertiseActionProps {
  profile: ReviewerProfile;
}

export const AddExpertiseAction = ({ profile }: AddExpertiseActionProps) => {
  const { openDialog } = useModal();

  const handleAddExpertise = () => {
    openDialog(ExpertiseFormDialog, {
      resolve: { profile },
      size: 'sm',
    });
  };

  return (
    <ActionItem
      title={translate('Expertise')}
      action={handleAddExpertise}
      iconNode={<LightbulbIcon weight="bold" />}
    />
  );
};
