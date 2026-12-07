import { ChatCircleTextIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useCallback } from 'react';
import {
  describeWindow,
  FeedbackCollector,
  FeedbackContext,
  FeedbackWidget,
  openFeedbackWidget,
} from 'waldur-feedback';
import { getUserLocale, translate } from 'waldur-i18n-runtime';
// waldur-js-client is deliberately absent from this package's package.json —
// see the comment on the same import in packages/api-client/src/requestHelpers.ts.
import { feedbackCollectorsAvailableRetrieve } from 'waldur-js-client';
import { IconButton } from 'waldur-ui';

import { useCurrentUser } from './useCurrentUser';

/**
 * The collector the user may send feedback to from the app `appName`: one
 * when the operator switched feedback on for the app (/users/me/
 * `micro_app_feedback`) and an open collector targets the user, else null.
 */
const useMicroAppFeedbackCollector = (appName?: string) => {
  const user = useCurrentUser();
  const enabled = Boolean(appName && user?.microAppFeedback?.includes(appName));
  const { data } = useQuery({
    queryKey: ['MicroAppFeedbackCollector', appName, user?.uuid],
    // 204 when no collector's audience includes the user.
    queryFn: () =>
      feedbackCollectorsAvailableRetrieve().then(({ data }) =>
        data && 'uuid' in data ? (data as FeedbackCollector) : null,
      ),
    enabled,
    staleTime: 30 * 60 * 1000,
  });
  return enabled ? (data ?? null) : null;
};

/**
 * What a report from an app carries besides the user's words: the app, the
 * page's address (without its query, which may hold a secret), the browser,
 * the window and the language. The user sees each on the Review step and can
 * leave it out.
 */
export const captureAppContext = (appName: string): FeedbackContext => ({
  micro_app: appName,
  path: window.location.pathname,
  ...describeWindow(),
  locale: getUserLocale(),
});

/**
 * The top bar's feedback button, when the app collects feedback, and the
 * portal's widget behind it: pointing at an element, a page capture or an
 * image, the screenshot editor, the review of what is sent, and the
 * Alt+Shift+F (⌥⇧F) shortcut.
 */
export const AppFeedbackButton: FC<{ appName?: string }> = ({ appName }) => {
  const collector = useMicroAppFeedbackCollector(appName);
  const capture = useCallback(() => captureAppContext(appName), [appName]);
  const getFallbackPage = useCallback(() => document.title, []);
  if (!collector) return null;
  return (
    <>
      <IconButton
        icon={<ChatCircleTextIcon size={18} weight="bold" />}
        label={translate('Send feedback')}
        onClick={openFeedbackWidget}
      />
      <FeedbackWidget
        collector={collector}
        captureContext={capture}
        getFallbackPage={getFallbackPage}
        allowLauncher={false}
      />
    </>
  );
};
