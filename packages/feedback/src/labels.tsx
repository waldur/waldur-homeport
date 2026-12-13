import { translate } from 'waldur-i18n-runtime';
import { Badge, BadgeVariant } from 'waldur-ui';

import { FeedbackSentiment } from './types';

export const getSentimentOptions = (): {
  value: FeedbackSentiment;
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
    description: translate('Something you would like us to do.'),
  },
];

/**
 * What the comment step asks for, by topic: praise, a problem and an idea
 * call for different answers. `missing` is shown while a required comment
 * is empty; a comment on what works well is optional.
 */
export const getCommentPrompt = (
  sentiment?: FeedbackSentiment,
): { description: string; missing: string } => {
  switch (sentiment) {
    case 'positive':
      return {
        description: translate('What works well, and how does it help you?'),
        missing: translate('Describe what works well.'),
      };
    case 'idea':
      return {
        description: translate(
          'What would you like to do, and how would it help you?',
        ),
        missing: translate('Describe your idea.'),
      };
    default:
      return {
        description: translate(
          'What did you expect, and what happened instead?',
        ),
        missing: translate('Describe what you noticed.'),
      };
  }
};

const SENTIMENT_VARIANT: Record<FeedbackSentiment, BadgeVariant> = {
  positive: 'success',
  negative: 'danger',
  idea: 'purple',
};

export const SentimentBadge = ({
  sentiment,
}: {
  sentiment: FeedbackSentiment;
}) => {
  const option = getSentimentOptions().find((item) => item.value === sentiment);
  return (
    <Badge
      variant={SENTIMENT_VARIANT[sentiment] ?? 'neutral'}
      shape="pill"
      tone="outline"
    >
      {option?.label ?? sentiment}
    </Badge>
  );
};
