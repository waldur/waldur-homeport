import { CookieIcon } from '@phosphor-icons/react';
import { FC, useRef, useState } from 'react';
import { CookieConsent } from 'waldur-js-client';

import { BaseButton, Switch, Tooltip } from 'waldur-ui';

import { Link } from '@/core/Link';
import { applyAnalyticsConsent, matomoConfigured } from '@/core/matomo';
import { ImpersonationStorage } from '@/core/StorageManager';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useImpersonatorUser, useSetUser, useUser } from '@/workspace/hooks';

import {
  canRecordOnAccount,
  initialAnalyticsEnabled,
  putCookieConsent,
} from './cookieConsent';
import { markVisitChoice } from './CookiesStorage';

import './CookieSettingsDialog.css';

interface CookieSettingsDialogProps {
  close?: () => void;
}

interface CookieCategoryProps {
  title: string;
  description: string;
  value: boolean;
  disabled?: boolean;
  disabledReason?: string;
  onCheckedChange?: (checked: boolean) => void;
}

const CookieCategory: FC<CookieCategoryProps> = ({
  title,
  description,
  value,
  disabled,
  disabledReason,
  onCheckedChange,
}) => (
  <div className="cookie-settings-category border-b border-b-secondary py-3">
    <div className="flex items-start justify-between gap-2.5">
      <div>
        <div className="font-medium">{title}</div>
        <div className="text-quaternary text-xs">{description}</div>
      </div>
      {disabledReason ? (
        <Tooltip label={disabledReason}>
          <span className="inline-flex shrink-0">
            <Switch
              aria-label={title}
              checked={value}
              disabled={disabled}
              onCheckedChange={onCheckedChange}
              className="pointer-events-none mb-0 shrink-0"
            />
          </span>
        </Tooltip>
      ) : (
        <Switch
          aria-label={title}
          checked={value}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
          className="mb-0 shrink-0"
        />
      )}
    </div>
  </div>
);

export const CookieSettingsDialog: FC<CookieSettingsDialogProps> = ({
  close,
}) => {
  const user = useUser();
  const setUser = useSetUser();
  const userRef = useRef(user);
  userRef.current = user;
  const impersonating = Boolean(
    useImpersonatorUser() || ImpersonationStorage.get(),
  );
  const analyticsOffered = matomoConfigured();
  const [analytics, setAnalytics] = useState(() =>
    initialAnalyticsEnabled(user),
  );

  const { mutate, isPending } = useManagedMutation<
    CookieConsent | null,
    Error,
    void
  >({
    mutationFn: async () => {
      if (!analyticsOffered) return null;
      const current = userRef.current;
      if (!canRecordOnAccount(current, impersonating)) {
        applyAnalyticsConsent(analytics);
        markVisitChoice(analytics ? 'true' : 'essential');
        return null;
      }
      const saved = await putCookieConsent(analytics);
      const latest = userRef.current;
      if (!latest || !current?.uuid || latest.uuid !== current.uuid) {
        return saved;
      }
      setUser({ ...latest, cookie_consent: saved });
      applyAnalyticsConsent(analytics);
      // Kept until a refresh reports this choice, so an older response
      // cannot put the previous account value back.
      markVisitChoice(analytics ? 'true' : 'essential');
      return saved;
    },
    // Production closes through the close prop ModalRoot passes in.
    closeModal: false,
    onSuccess: () => close?.(),
    successMessage: translate('Cookie settings saved.'),
    errorMessage: translate('Unable to save cookie settings.'),
  });

  return (
    <ModalDialog
      title={translate('Cookie settings')}
      iconNode={<CookieIcon weight="bold" />}
      iconColor="warning"
      bodyClassName="pt-0 pb-1.5"
      footer={
        <div className="flex items-center justify-between w-full gap-2.5">
          <Link
            state="about.privacy"
            label={translate('View Privacy Policy')}
            className="text-brand"
            onClick={close}
          />
          <div className="flex gap-2.5">
            <CloseDialogButton
              className="min-w-dialog-action"
              onClick={close}
            />
            <BaseButton
              label={translate('Save')}
              variant="primary"
              className="min-w-dialog-action"
              pending={isPending}
              disabled={impersonating}
              disabledReason={
                impersonating
                  ? translate(
                      'Only you can change this, through your own sign-in.',
                    )
                  : undefined
              }
              onClick={() => {
                if (!analyticsOffered) {
                  close?.();
                  return;
                }
                mutate();
              }}
            />
          </div>
        </div>
      }
    >
      <CookieCategory
        title={translate('Strictly necessary')}
        description={translate(
          'These cookies are required for the site to work and stay on.',
        )}
        value
        disabled
        disabledReason={translate('Strictly necessary cookies stay on.')}
      />
      {analyticsOffered && (
        <CookieCategory
          title={translate('Analytics cookies')}
          description={translate(
            'Help us understand how the site is used. Turning them off stops analytics and removes its cookies.',
          )}
          value={analytics}
          disabled={impersonating || isPending}
          disabledReason={
            impersonating
              ? translate('Only you can change this, through your own sign-in.')
              : undefined
          }
          onCheckedChange={setAnalytics}
        />
      )}
    </ModalDialog>
  );
};
