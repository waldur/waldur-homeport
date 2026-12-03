import {
  QueryClient,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { useEffect } from 'react';
import {
  MatrixEmailSettings,
  matrixEmailSettingsPartialUpdate,
  matrixEmailSettingsRetrieve,
  PatchedMatrixEmailSettingsRequest,
} from 'waldur-js-client';

import { UI_STALE_TIME } from '@/core/constants';
import { OWN_ERROR_STATE, retryServerErrors } from '@/core/queryRetry';
import { createTabChannel } from '@/core/tabChannel';
import { getErrorStatus } from '@/error/utils';
import { translate } from '@/i18n';
import { isMatrixChatEnabled } from '@/matrix/utils';
import { useUser } from '@/workspace/hooks';

const CHAT_EMAIL_SETTINGS_QUERY_KEY = ['matrix-email-settings'];
const CHAT_EMAIL_SETTINGS_MUTATION_KEY = ['matrix-email-settings-update'];

// A change saved in one tab makes this browser's other Waldur tabs refetch at
// once: a hidden tab would otherwise go on posting desktop notifications
// through a new pause until its copy went stale. Where the channel is refused,
// the other tabs catch up on focus.
const settingsChannel = createTabChannel<'changed'>(
  'waldur/chat/email-settings',
);

const tellOtherTabs = () => settingsChannel.post('changed');

/**
 * For a change made without this hook, such as the unsubscribe link: this tab
 * refetches, and so do the others. Where nobody is signed in the query is off,
 * so nothing is fetched.
 */
export const refreshChatEmailSettings = (queryClient: QueryClient) => {
  void queryClient.invalidateQueries({
    queryKey: CHAT_EMAIL_SETTINGS_QUERY_KEY,
  });
  tellOtherTabs();
};

// The server refuses a pause more than 7 days and 10 minutes ahead: the ask
// log keeps 7 days, and a longer pause would drop asks unmailed. Staying a
// minute under 7 days leaves room for a browser clock that runs a little fast.
// In hours, which luxon adds as absolute time: across a clock change seven
// calendar days are 7 days and an hour.
const LATEST_PAUSE = { hours: 7 * 24 };
const CLOCK_SLACK = { minutes: 1 };
const MORNING_HOUR = 8;

/** A stored pause ends by itself; the server keeps the past time until changed. */
export const isChatEmailPaused = (
  settings: MatrixEmailSettings | null | undefined,
  now: DateTime = DateTime.now(),
): boolean =>
  Boolean(settings?.pause_until) &&
  DateTime.fromISO(settings.pause_until) > now;

export interface PausePreset {
  key: 'hour' | 'morning' | 'week';
  label: string;
  until: DateTime;
}

export const getPausePresets = (
  now: DateTime = DateTime.now(),
): PausePreset[] => {
  const latest = now.plus(LATEST_PAUSE).minus(CLOCK_SLACK);
  // Always the next calendar day, as the label says: at 07:30 a pause until
  // today's 08:00 would be gone before it was noticed.
  const tomorrowMorning = now
    .startOf('day')
    .plus({ days: 1 })
    .set({ hour: MORNING_HOUR });
  const presets: PausePreset[] = [
    { key: 'hour', label: translate('1 hour'), until: now.plus({ hours: 1 }) },
    {
      key: 'morning',
      label: translate('Until tomorrow morning'),
      until: tomorrowMorning,
    },
    { key: 'week', label: translate('1 week'), until: latest },
  ];
  return presets.map((preset) => ({
    ...preset,
    until: DateTime.min(preset.until, latest),
  }));
};

/**
 * The user's own chat email level and pause. `data` is null when they have
 * no chat account yet, and the query doesn't run while chat is switched off
 * or nobody is signed in.
 */
export const useChatEmailSettings = () => {
  const queryClient = useQueryClient();
  const user = useUser();
  const enabled = isMatrixChatEnabled() && Boolean(user?.uuid);
  // Per user: impersonation switches the user in place, and must not reuse
  // the previous identity's settings.
  const queryKey = [...CHAT_EMAIL_SETTINGS_QUERY_KEY, user?.uuid];
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      try {
        return (await matrixEmailSettingsRetrieve()).data;
      } catch (error) {
        if (getErrorStatus(error) === 404) return null;
        throw error;
      }
    },
    // The toasts ask on every page, the login page too: an anonymous request
    // answers 401, which the interceptor takes for an expired session (see
    // useMemberMatrixRooms).
    enabled,
    // The chat toasts read it on every page: a failure must not send the
    // user to an error page.
    meta: OWN_ERROR_STATE,
    retry: retryServerErrors(),
    staleTime: UI_STALE_TIME,
    // Stale or not: a pause set on another device takes effect the next time
    // a Waldur tab is looked at.
    refetchOnWindowFocus: 'always',
  });
  useEffect(() => {
    if (!enabled) return;
    return settingsChannel.subscribe(() =>
      queryClient.invalidateQueries({
        queryKey: CHAT_EMAIL_SETTINGS_QUERY_KEY,
      }),
    );
  }, [enabled, queryClient]);
  const mutation = useMutation({
    mutationKey: CHAT_EMAIL_SETTINGS_MUTATION_KEY,
    mutationFn: async (patch: PatchedMatrixEmailSettingsRequest) =>
      (await matrixEmailSettingsPartialUpdate({ body: patch })).data,
    // The answer is the whole settings object, so the toasts see a new pause
    // without another request.
    onSuccess: (settings) => {
      queryClient.setQueryData(queryKey, settings);
      tellOtherTabs();
    },
  });
  const pendingSaves = useIsMutating({
    mutationKey: CHAT_EMAIL_SETTINGS_MUTATION_KEY,
  });
  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    update: mutation.mutateAsync,
    // Every caller's save, not only this one's: each answer is the whole
    // settings object, so a level save and a pause save answering out of
    // order would leave the older one on screen.
    isUpdating: pendingSaves > 0,
  };
};
