import { XIcon } from '@phosphor-icons/react';
import { useCallback, useState } from 'react';

import { AlertItem, BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';

import { URGENCY_CONFIG } from './constants';
import { getEarliestSecurityRelease } from './labels';
import { SecurityAlert } from './types';

interface SecurityAlertBannerProps {
  alert: SecurityAlert;
  currentVersion: string;
}

// Keyed on the fixing releases too, so dismissing one alert doesn't also hide
// a different alert of the same urgency that appears later in the session.
const getDismissKey = (alert: SecurityAlert) =>
  `dismissed_security_alert_${alert.max_urgency}_${alert.versions
    .map((v) => v.version)
    .join(',')}`;

export const SecurityAlertBanner = ({
  alert,
  currentVersion,
}: SecurityAlertBannerProps) => {
  const [dismissed, setDismissed] = useState(() => {
    if (alert.max_urgency === 'critical') return false;
    return sessionStorage.getItem(getDismissKey(alert)) === 'true';
  });

  const handleDismiss = useCallback(() => {
    sessionStorage.setItem(getDismissKey(alert), 'true');
    setDismissed(true);
  }, [alert]);

  if (dismissed) return null;
  if (alert.max_urgency !== 'critical' && alert.max_urgency !== 'high')
    return null;

  const isCritical = alert.max_urgency === 'critical';
  const urgency =
    URGENCY_CONFIG[alert.max_urgency]?.label() ?? alert.max_urgency;
  const fixedFrom = getEarliestSecurityRelease(alert.versions);

  return (
    <AlertItem
      variant={isCritical ? 'error' : 'warning'}
      type="floating"
      className="mb-1.5"
      title={
        isCritical
          ? translate('Security alert')
          : translate('Security update available')
      }
      body={
        <>
          <div>{translate('{urgency} urgency.', { urgency })}</div>
          <div>
            {translate('Your version ({version}) is affected.', {
              version: currentVersion,
            })}{' '}
            {fixedFrom &&
              translate('Fixed in {version} and later.', {
                version: fixedFrom,
              })}
          </div>
        </>
      }
      actions={
        !isCritical && (
          <BaseButton
            size="lg"
            iconNode={<XIcon weight="bold" />}
            tooltip={translate('Dismiss')}
            onClick={handleDismiss}
            variant="text-primary"
          />
        )
      }
    />
  );
};
