import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentStateAndParams } from '@uirouter/react';
import { FC } from 'react';
import { matrixEmailUnsubscribe } from 'waldur-js-client';

import { AlertItem, BaseButton } from 'waldur-ui';

import { Link } from '@/core/Link';
import { Panel } from '@/core/Panel';
import { getErrorStatus } from '@/error/utils';
import { translate } from '@/i18n';
import { refreshChatEmailSettings } from '@/matrix/chat/useChatEmailSettings';
import { useTitle } from '@/navigation/title';
import { useNotify } from '@/store/notify';

/**
 * Where the chat mail's footer link lands, signed in or not. Mail scanners
 * open every link, so opening the page changes nothing: only the button does.
 */
export const ChatEmailUnsubscribe: FC = () => {
  useTitle(translate('Chat email'));
  const {
    params: { token },
  } = useCurrentStateAndParams();
  const { showErrorResponse } = useNotify();
  const queryClient = useQueryClient();
  const { mutate, isPending, isSuccess, error } = useMutation({
    mutationFn: () => matrixEmailUnsubscribe({ body: { token } }),
    // Signed in, the toasts hold the old level, fresh enough that the
    // settings link would show it. The answer is only the level, so refetch.
    onSuccess: () => refreshChatEmailSettings(queryClient),
    onError: (e) => {
      // A refused token is answered on the page itself.
      if (getErrorStatus(e) !== 400) {
        showErrorResponse(e, translate('Unable to turn off chat email.'));
      }
    },
  });
  const settingsLink = (
    <Link
      state="chat-notification-settings"
      label={translate('Notification settings')}
    />
  );

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Panel
        cardBordered
        className="w-full max-w-[480px]"
        title={translate('Unsubscribe from chat email')}
      >
        {isSuccess ? (
          <AlertItem
            type="floating"
            variant="success"
            title={translate(
              'Chat email is off for the address this mail went to.',
            )}
            actions={settingsLink}
          />
        ) : getErrorStatus(error) === 400 ? (
          <AlertItem
            type="floating"
            variant="error"
            title={translate("This link has expired or isn't valid.")}
            body={translate(
              'It may come from a mail sent before you last changed your chat email settings. You can turn chat email off there.',
            )}
            actions={settingsLink}
          />
        ) : (
          <>
            <p className="mb-5">
              {translate(
                "You'll stop getting email about chat messages you haven't read.",
              )}
            </p>
            <BaseButton
              variant="primary"
              label={translate('Turn off chat email')}
              pending={isPending}
              onClick={() => mutate()}
            />
          </>
        )}
      </Panel>
    </div>
  );
};
