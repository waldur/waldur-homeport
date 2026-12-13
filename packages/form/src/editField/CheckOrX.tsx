import { translate } from 'waldur-i18n-runtime';

export const CheckOrX = ({ value }: { value: unknown }) =>
  value ? <>{translate('Enabled')}</> : <>{translate('Disabled')}</>;
