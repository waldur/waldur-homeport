import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@uirouter/react';
import { FC, useCallback } from 'react';

import { FeedbackWidget as SharedFeedbackWidget } from 'waldur-feedback';

import { captureContext } from './context';
import { useAvailableCollector } from './useAvailableCollector';

// The widget is shared with the micro-apps (waldur-feedback); the portal
// supplies its collector, its context and its route breadcrumbs.
export { openFeedbackWidget } from 'waldur-feedback';

/**
 * The widget's entry points (floating launcher, keyboard shortcut, the user
 * menu item through `openFeedbackWidget`) for the portal.
 */
export const FeedbackWidget: FC = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { collector, customerUuid, projectUuid } = useAvailableCollector();
  const capture = useCallback(
    () => captureContext(router, { customerUuid, projectUuid }),
    [router, customerUuid, projectUuid],
  );
  // The route's own breadcrumbs, as table titles read them.
  const getFallbackPage = useCallback(
    () =>
      router.globals.$current.path
        .filter((part) => part.data?.breadcrumb)
        .map((part) => part.data.breadcrumb())
        .flat()
        .filter(Boolean)
        .join(' › '),
    [router],
  );
  const onSent = useCallback(
    () =>
      queryClient.invalidateQueries({
        queryKey: ['table', 'MyFeedbackReports'],
      }),
    [queryClient],
  );
  return (
    <SharedFeedbackWidget
      collector={collector}
      captureContext={capture}
      getFallbackPage={getFallbackPage}
      onSent={onSent}
    />
  );
};
