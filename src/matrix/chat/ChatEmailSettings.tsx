import { FC } from 'react';
import {
  EmailLevelEnum,
  PatchedMatrixEmailSettingsRequest,
} from 'waldur-js-client';

import { AlertItem, BaseButton, RadioGroup, RadioGroupOption } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { useNotify } from '@/store/notify';

import {
  getPausePresets,
  isChatEmailPaused,
  PausePreset,
  useChatEmailSettings,
} from './useChatEmailSettings';

const getLevelOptions = (): RadioGroupOption<EmailLevelEnum>[] => [
  {
    value: 'off',
    label: translate('Off'),
    description: translate('No chat email.'),
  },
  {
    value: 'mentions',
    label: translate('Mentions'),
    description: translate(
      "When someone mentions you or adds you to a project chat, and you haven't read it within an hour.",
    ),
  },
  {
    value: 'all',
    // Not "All": next to a room's All, which counts every message, it would
    // read as an email per message.
    label: translate('Mentions and a daily summary'),
    description: translate(
      "Mentions, and each morning the other messages you haven't read.",
    ),
  },
];

const useSaveChatEmail = () => {
  const { data, update, isUpdating } = useChatEmailSettings();
  const { showSuccess, showErrorResponse } = useNotify();
  const save = (patch: PatchedMatrixEmailSettingsRequest, message: string) =>
    update(patch).then(
      () => showSuccess(message),
      (e) =>
        showErrorResponse(
          e,
          translate('Unable to update chat email settings.'),
        ),
    );
  return { data, isUpdating, save };
};

/** The account's chat email level. Renders nothing until settings load. */
export const ChatEmailLevelSetting: FC = () => {
  const { data, isUpdating, save } = useSaveChatEmail();
  if (!data) return null;
  return (
    <>
      {!data.mail_available && (
        <AlertItem
          type="floating"
          variant="warning"
          className="mb-5"
          title={translate("Chat email isn't available")}
          body={translate(
            "The operator of this portal hasn't switched chat email on, so no level sends any email.",
          )}
        />
      )}
      <RadioGroup
        label={translate('When to email me')}
        options={getLevelOptions()}
        value={data.email_level}
        onValueChange={(email_level) =>
          save({ email_level }, translate('Chat email level updated.'))
        }
        disabled={!data.mail_available || isUpdating}
      />
    </>
  );
};

/**
 * Pause holds chat email, the chat toasts and desktop notifications alike.
 * Renders nothing until settings load.
 */
export const ChatPauseSetting: FC = () => {
  const { data, isUpdating, save } = useSaveChatEmail();
  if (!data) return null;

  // Worked out on the click, not on render: a page left open would send an
  // end that has already passed.
  const pause = (key: PausePreset['key']) => {
    const { until } = getPausePresets().find((preset) => preset.key === key);
    save(
      { pause_until: until.toUTC().toISO() },
      translate('Chat notifications paused.'),
    );
  };

  // The heading and what a pause holds come from the section around it.
  return isChatEmailPaused(data) ? (
    <div className="flex flex-wrap items-center gap-3">
      <span>
        {translate('Paused until {time}.', {
          time: formatDateTime(data.pause_until),
        })}
      </span>
      <BaseButton
        label={translate('Resume')}
        variant="tertiary"
        onClick={() =>
          save({ pause_until: null }, translate('Chat notifications resumed.'))
        }
        disabled={isUpdating}
        disabledReason={translate('Saving...')}
      />
    </div>
  ) : (
    <div className="flex flex-wrap gap-2">
      {getPausePresets().map((preset) => (
        <BaseButton
          key={preset.key}
          label={preset.label}
          variant="tertiary"
          onClick={() => pause(preset.key)}
          disabled={isUpdating}
          disabledReason={translate('Saving...')}
        />
      ))}
    </div>
  );
};
