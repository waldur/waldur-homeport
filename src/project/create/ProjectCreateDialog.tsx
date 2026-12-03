import { useRouter } from '@uirouter/react';

import { ProjectCreateDialog as SharedProjectCreateDialog } from 'waldur-projects';

import { ENV } from '@/core/config';
import { defaultCurrency } from '@/core/formatCurrency';
import { ImageGroup } from '@/form';
import { translate } from '@/i18n';
import { QuestionAnswerField } from '@/marketplace-checklist/QuestionAnswerField';
import { useUser } from '@/workspace/hooks';
import { checkIsStaff } from '@/workspace/selectors';
import { Customer } from '@/workspace/types';

interface ProjectCreateDialogProps {
  customer?: Customer;
  refetch?: () => void;
}

/**
 * waldur-projects' create-project wizard, with what only the portal has: its
 * configuration and staff flag, its metadata question fields and image
 * field, and its router to open the new project.
 */
export const ProjectCreateDialog = ({
  customer,
  refetch,
}: ProjectCreateDialogProps) => {
  const router = useRouter();
  // Staff-only parts of the wizard (the slug, every affiliation): the
  // workspace's staff check, not a permission, since no role grants them.
  const user = useUser();
  return (
    <SharedProjectCreateDialog
      customer={customer}
      refetch={refetch}
      config={ENV}
      isStaff={checkIsStaff(user)}
      formatMoney={defaultCurrency}
      renderQuestion={(question, name) => (
        <QuestionAnswerField name={name} question={question} />
      )}
      renderImageField={() => (
        <ImageGroup name="image" label={translate('Project image')} />
      )}
      onCreated={(project) =>
        router.stateService.go('project.dashboard', { uuid: project.uuid })
      }
    />
  );
};
