import { BadgeVariant } from 'waldur-ui';

import { StateIndicator } from '@/core/StateIndicator';
import { translate } from '@/i18n';

import { FeedbackReportState, FeedbackSentiment } from './types';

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
    description: translate('Something you would like Waldur to do.'),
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
    <StateIndicator
      variant={SENTIMENT_VARIANT[sentiment] ?? 'neutral'}
      label={option?.label ?? sentiment}
      tone="outline"
      shape="pill"
    />
  );
};

export const getReportStateOptions = (): {
  value: FeedbackReportState;
  label: string;
}[] => [
  { value: 'new', label: translate('New') },
  { value: 'triaged', label: translate('Triaged') },
  { value: 'planned', label: translate('Planned') },
  { value: 'done', label: translate('Done') },
  { value: 'wont_fix', label: translate("Won't fix") },
  { value: 'duplicate', label: translate('Duplicate') },
];

const STATE_VARIANT: Record<FeedbackReportState, BadgeVariant> = {
  new: 'info',
  triaged: 'warning',
  planned: 'purple',
  done: 'success',
  wont_fix: 'neutral',
  duplicate: 'neutral',
};

export const ReportStateBadge = ({ state }: { state: FeedbackReportState }) => (
  <StateIndicator
    variant={STATE_VARIANT[state] ?? 'neutral'}
    label={
      getReportStateOptions().find((item) => item.value === state)?.label ??
      state
    }
    tone="outline"
    shape="pill"
  />
);
