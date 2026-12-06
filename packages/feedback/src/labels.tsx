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
