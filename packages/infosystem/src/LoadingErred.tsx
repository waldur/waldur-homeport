import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton } from 'waldur-ui';

/** What a part of a page shows when its data did not load: the portal's
 * LoadingErred, for the infosystem micro-apps. */
export const LoadingErred: FC<{
  loadData: () => void;
  message?: string;
  className?: string;
}> = ({ loadData, message, className }) => (
  <div className={`text-center ${className ?? ''}`}>
    <h3>{message || translate('Unable to load data.')}</h3>
    <BaseButton
      onClick={loadData}
      label={translate('Reload')}
      iconNode={<ArrowsClockwiseIcon weight="bold" />}
      variant="primary"
      size="lg"
    />
  </div>
);
