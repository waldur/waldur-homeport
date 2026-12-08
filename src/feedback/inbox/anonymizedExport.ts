import { feedbackReportsList } from 'waldur-js-client';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import saveAsCsv from '@/table/exporters/csv';
import { TableFullExport } from '@/table/types';

import { getReportStateLabel, getSentimentLabel } from '../labels';
import { FeedbackReport } from '../types';

// Without the path, the element and its page: they can name a project.
export const toAnonymizedRow = (row: FeedbackReport) => ({
  [translate('Sent')]: formatDate(row.created),
  [translate('Sentiment')]: getSentimentLabel(row.sentiment),
  [translate('Comment')]: row.comment,
  [translate('Route')]: row.context.route_name,
  [translate('Version')]: row.backend_version,
  [translate('State')]: getReportStateLabel(row.state),
  [translate('Tags')]: row.tags,
});

export const getAnonymizedExport = (
  filter: Record<string, any>,
): TableFullExport => ({
  label: translate('Anonymized'),
  description: translate(
    'Without names, organizations, page addresses and screenshots. Comments are exported as written, so check them for personal data.',
  ),
  download: async ({ query, signal }) => {
    const rows = await getAllPages((page) =>
      feedbackReportsList({
        query: { ...filter, query, page, page_size: MAX_PAGE_SIZE },
        signal,
      }),
    );
    if (signal?.aborted) return;
    saveAsCsv(
      'feedback-anonymized',
      (rows as FeedbackReport[]).map(toAnonymizedRow),
    );
  },
});
