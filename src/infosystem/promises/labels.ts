import { translate } from '@/i18n';

import { PromiseSource } from './api';

export const getSourceOptions = (): {
  value: PromiseSource;
  label: string;
}[] => [
  { value: 'contract', label: translate('Contract') },
  { value: 'target', label: translate('Target') },
  { value: 'measured', label: translate('Measured') },
];

export const getSourceLabel = (source: PromiseSource) =>
  getSourceOptions().find((option) => option.value === source)?.label || source;
