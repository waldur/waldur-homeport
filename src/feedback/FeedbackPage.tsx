import { translate } from '@/i18n';
import { TableWithTabs } from '@/table/TableWithTabs';

import { FeedbackCollectorsList } from './collectors/FeedbackCollectorsList';
import { FeedbackSurveysList } from './FeedbackSurveysList';
import { FeedbackInbox } from './inbox/FeedbackInbox';

const TABS = [
  { key: 'inbox', title: translate('Inbox'), component: FeedbackInbox },
  {
    key: 'collectors',
    title: translate('Collectors'),
    component: FeedbackCollectorsList,
  },
  {
    key: 'surveys',
    title: translate('Surveys'),
    component: FeedbackSurveysList,
  },
];

export const FeedbackPage = () => (
  <TableWithTabs
    title={translate('Feedback')}
    tabs={TABS}
    syncWithUrlKey="tab"
  />
);
