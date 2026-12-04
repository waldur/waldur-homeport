import { ChatCircleTextIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useState } from 'react';
import { getUserLocale, translate } from 'waldur-i18n-runtime';
// waldur-js-client is deliberately absent from this package's package.json —
// see the comment on the same import in packages/api-client/src/requestHelpers.ts.
import {
  FeedbackCollector,
  SentimentEnum,
  feedbackCollectorsAvailableRetrieve,
  feedbackReportsCreate,
} from 'waldur-js-client';
import {
  BaseButton,
  FormField,
  FormLabel,
  FormText,
  IconButton,
  ModalDialog,
  RadioGroup,
  Textarea,
  useModal,
} from 'waldur-ui';

import { useCurrentUser } from './useCurrentUser';
import { useManagedMutation } from './useManagedMutation';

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

// Checked in order: Edge's agent also names Chrome and Safari, Chrome's names
// Safari, Android's names Linux and iOS's names Mac OS X.
const BROWSERS: [string, RegExp][] = [
  ['Edge', /Edg\/(\d+)/],
  ['Firefox', /Firefox\/(\d+)/],
  ['Chrome', /Chrome\/(\d+)/],
  ['Safari', /Version\/(\d+).*Safari\//],
];

const describeBrowser = (userAgent: string) => {
  const found = BROWSERS.map(
    ([name, pattern]) => [name, pattern.exec(userAgent)?.[1]] as const,
  ).find(([, version]) => version);
  return found ? `${found[0]} ${found[1]}` : translate('Unknown browser');
};

/**
 * What a report from an app carries besides the user's words: the app, the
 * page's address (without its query, which may hold a secret), the browser,
 * the window and the language.
 */
export const captureAppContext = (appName: string) => ({
  micro_app: appName,
  path: window.location.pathname,
  browser: describeBrowser(navigator.userAgent),
  viewport: `${window.innerWidth} × ${window.innerHeight}`,
  locale: getUserLocale(),
});

const getSentimentOptions = (): {
  value: SentimentEnum;
  label: string;
  description: string;
}[] => [
  {
    value: 'positive',
    label: translate('Something works well'),
    description: translate('Tell us what you like, so we keep it.'),
  },
  {
    value: 'negative',
    label: translate('Something is wrong'),
    description: translate('A bug, an error or something confusing.'),
  },
  {
    value: 'idea',
    label: translate('I have an idea'),
    description: translate('Something you would like the app to do.'),
  },
];

interface DialogProps {
  resolve: { collector: FeedbackCollector; appName: string };
}

/** Topic and comment; the context is listed, so the user knows what goes. */
export const SendAppFeedbackDialog: FC<DialogProps> = ({
  resolve: { collector, appName },
}) => {
  const [sentiment, setSentiment] = useState<SentimentEnum>();
  const [comment, setComment] = useState('');
  const context = captureAppContext(appName);
  const needsComment = sentiment !== 'positive';
  const missing = !sentiment
    ? translate('Choose what your feedback is about.')
    : needsComment && !comment.trim()
      ? translate('Describe what you noticed.')
      : undefined;
  const send = useManagedMutation({
    mutationFn: () =>
      feedbackReportsCreate({
        body: {
          collector: collector.uuid,
          sentiment,
          comment: comment.trim(),
          // `micro_app` is not in the published SDK's context keys yet.
          context: context as never,
        },
      }),
    successMessage: translate('Thank you! Your feedback has been sent.'),
    errorMessage: translate('Unable to send your feedback.'),
  });
  return (
    <ModalDialog
      title={translate('Send feedback')}
      subtitle={collector.name}
      iconNode={<ChatCircleTextIcon weight="bold" />}
      footer={
        <BaseButton
          variant="primary"
          size="lg"
          className="min-w-dialog-action"
          label={translate('Send')}
          disabled={Boolean(missing)}
          tooltip={missing}
          pending={send.isPending}
          onClick={() => send.mutate(undefined)}
        />
      }
    >
      <div className="flex flex-col gap-5">
        <RadioGroup
          label={translate('What is it about?')}
          options={getSentimentOptions()}
          value={sentiment}
          onValueChange={(value) => setSentiment(value as SentimentEnum)}
        />
        <FormField controlId="app-feedback-comment">
          <FormLabel>
            {needsComment
              ? translate('Comment')
              : translate('Comment (optional)')}
          </FormLabel>
          <Textarea
            id="app-feedback-comment"
            rows={4}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </FormField>
        <FormText variant="muted">
          {translate(
            'Sent with it: this app, the page address ({path}), your browser, the window size and your language.',
            { path: context.path },
          )}
        </FormText>
      </div>
    </ModalDialog>
  );
};

/** The top bar's feedback button, when the app collects feedback. */
export const AppFeedbackButton: FC<{ appName?: string }> = ({ appName }) => {
  const collector = useMicroAppFeedbackCollector(appName);
  const { openDialog } = useModal();
  if (!collector) return null;
  return (
    <IconButton
      icon={<ChatCircleTextIcon size={18} weight="bold" />}
      label={translate('Send feedback')}
      onClick={() =>
        openDialog(SendAppFeedbackDialog, {
          resolve: { collector, appName },
          size: 'md',
        })
      }
    />
  );
};
