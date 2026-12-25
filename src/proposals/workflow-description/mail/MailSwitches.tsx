import { FC } from 'react';
import {
  CallNotificationSetting,
  proposalProtectedCallsNotificationSettingsSet,
  WorkflowDescriptionAlwaysSent,
} from 'waldur-js-client';

import { AlertItem, Badge, BaseButton, Switch } from 'waldur-ui';

import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { callWorkflowDescriptionKey, callWorkflowHistoryKey } from '../queries';

import { useCanEditMail } from './MailDialog';
import { mailSettingsKey, useMailSettings } from './queries';

/** Why a mail's switch cannot be used, or undefined when it can. */
const switchReason = (
  setting: CallNotificationSetting,
  canEdit: boolean,
): string | undefined =>
  !setting.enabled_by_portal
    ? translate(
        'Switched off for the whole portal, so it is not sent on any call.',
      )
    : !canEdit
      ? translate('Only those who manage the call change this, until archived.')
      : undefined;

const MailSwitch: FC<{
  callUuid: string;
  setting: CallNotificationSetting;
  canEdit: boolean;
  /** The mail, as the row calls it. */
  name: string;
  /** Whether the name is drawn: the row holds several. */
  showName: boolean;
}> = ({ callUuid, setting, canEdit, name, showName }) => {
  const { mutate, isPending } = useManagedMutation({
    mutationFn: (isEnabled: boolean) =>
      proposalProtectedCallsNotificationSettingsSet({
        path: { uuid: callUuid },
        body: { mail_type: setting.mail_type, is_enabled: isEnabled },
      }),
    successMessage: translate('The mail of the call has been updated.'),
    errorMessage: translate('Unable to switch the mail.'),
    closeModal: false,
    invalidateQueries: [
      { queryKey: mailSettingsKey(callUuid) },
      { queryKey: ['callMailPreview', callUuid] },
      { queryKey: callWorkflowDescriptionKey(callUuid) },
      { queryKey: callWorkflowHistoryKey(callUuid) },
    ],
  });
  const reason = switchReason(setting, canEdit);
  return (
    <Switch
      size="sm"
      checked={setting.is_enabled && setting.enabled_by_portal}
      onCheckedChange={(checked) => mutate(checked)}
      disabled={Boolean(reason) || isPending}
      label={showName ? name : undefined}
      aria-label={
        showName ? undefined : translate('Send: {mail}', { mail: name })
      }
      tooltip={reason}
      data-testid={`mail-switch-${setting.mail_type}`}
    />
  );
};

/** Above the table, where the switches of its rows could not be read. */
export const MailSwitchesError: FC<{ callUuid: string }> = ({ callUuid }) => {
  const { data, isError, isFetching, refetch } = useMailSettings(callUuid);
  if (!isError || data) return null;
  return (
    <AlertItem
      variant="error"
      type="floating"
      className="mb-4"
      title={translate('Unable to load which mail the call sends.')}
      actions={
        <BaseButton
          variant="tertiary"
          size="sm"
          label={translate('Try again')}
          pending={isFetching}
          onClick={() => refetch()}
        />
      }
    />
  );
};

/**
 * Whether the call sends the mails of one row, each with its switch. A mail
 * the workflow's rules send, or one no call may switch off, has none.
 */
export const MailSwitches: FC<{
  callUuid: string;
  row: WorkflowDescriptionAlwaysSent;
  /** What the row calls its mail. */
  rowName: string;
  /** Names one mail of a row that holds several. */
  labelOf(key: string): string;
}> = ({ callUuid, row, rowName, labelOf }) => {
  const { data: settings } = useMailSettings(callUuid);
  const canEdit = useCanEditMail(callUuid);
  const own = (settings ?? []).filter((setting) =>
    row.mail_types.includes(setting.mail_type),
  );
  if (!settings) return null;
  if (!own.length) return <>{translate('Always')}</>;
  return (
    <div className="flex flex-col items-start gap-1">
      {own.map((setting) => (
        <MailSwitch
          key={setting.mail_type}
          callUuid={callUuid}
          setting={setting}
          canEdit={canEdit}
          name={own.length > 1 ? labelOf(setting.mail_type) : rowName}
          showName={own.length > 1}
        />
      ))}
    </div>
  );
};

/** That the call, or template, described switches off mail of the row. */
export const SwitchedOffMark: FC = () => (
  <Badge
    variant="neutral"
    size="sm"
    shape="pill"
    tone="outline"
    data-testid="mail-switched-off"
  >
    {translate('Switched off')}
  </Badge>
);
