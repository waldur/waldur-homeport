import { translate } from '@/i18n';

import type { Criticality, DependencyType } from '../create/model';

export const getTypeOptions = () => [
  {
    value: 'depends_on' as DependencyType,
    label: translate('Depends on'),
    description: translate(
      'Blocks startup: it does not start without the other.',
    ),
  },
  {
    value: 'connects_to' as DependencyType,
    label: translate('Connects to'),
    description: translate('Informational: traffic only.'),
  },
];

export const getCriticalityOptions = () => [
  {
    value: 'hard' as Criticality,
    label: translate('Hard'),
    description: translate('It fails when the other fails.'),
  },
  {
    value: 'soft' as Criticality,
    label: translate('Soft'),
    description: translate('It degrades but keeps working.'),
  },
];

export const getTypeLabel = (type: string) =>
  getTypeOptions().find((option) => option.value === type)?.label || type;

export const getCriticalityLabel = (criticality: string) =>
  getCriticalityOptions().find((option) => option.value === criticality)
    ?.label || criticality;
