import { getSentimentOptions } from 'waldur-feedback';
import { BadgeVariant } from 'waldur-ui';

import { StateIndicator } from '@/core/StateIndicator';
import { translate } from '@/i18n';

import { FeedbackReport, FeedbackReportState } from './types';

// The widget's sentiment labels are shared with the micro-apps.
export { SentimentBadge } from 'waldur-feedback';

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

export const getReportStateLabel = (state: FeedbackReportState) =>
  getReportStateOptions().find((item) => item.value === state)?.label ?? state;

export const getSentimentLabel = (sentiment: FeedbackReport['sentiment']) =>
  getSentimentOptions().find((item) => item.value === sentiment)?.label ??
  sentiment;

export const isReportClosed = ({ state }: FeedbackReport) =>
  ['done', 'wont_fix', 'duplicate'].includes(state);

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
    label={getReportStateLabel(state)}
    tone="outline"
    shape="pill"
  />
);
