import { translate } from '@/i18n';
import { ProjectBillingVisibility } from '@/permissions/projectBillingVisibility';

export const getProjectBillingVisibilityOptions = (): {
  value: ProjectBillingVisibility;
  label: string;
}[] => [
  { value: 'all', label: translate('Everyone in the project') },
  {
    value: 'managers',
    label: translate('Project managers and administrators'),
  },
  { value: 'none', label: translate('Nobody in the project') },
];
