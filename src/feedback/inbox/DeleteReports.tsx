import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  feedbackReportsBulkDelete,
  feedbackReportsCount,
  feedbackReportsDestroy,
} from 'waldur-js-client';

import { fetchResultCount } from '@/core/api';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { FeedbackReport } from '../types';

/** As many reports as one bulk delete takes. */
export const MAX_BULK_DELETE = 500;

// Selection spans pages, so the UUIDs go in chunks to keep each URL short.
const COUNT_CHUNK = 100;

/** Reports marked as duplicates of these that stay after the delete. */
const countDuplicatesLeft = async (rows: FeedbackReport[]) => {
  const uuids = rows.map((row) => row.uuid);
  const chunks = [];
  for (let i = 0; i < uuids.length; i += COUNT_CHUNK) {
    chunks.push(uuids.slice(i, i + COUNT_CHUNK));
  }
  const counts = await Promise.all(
    chunks.map((chunk) =>
      // One comma-separated value: the backend keeps only the last of
      // repeated params.
      feedbackReportsCount({
        query: { duplicate_of_uuid: [chunk.join(',')] },
      }).then(fetchResultCount),
    ),
  );
  const selected = new Set(uuids);
  const deletedToo = rows.filter(
    (row) => row.duplicate_of && selected.has(row.duplicate_of),
  ).length;
  return counts.reduce((sum, count) => sum + count, 0) - deletedToo;
};

const DeleteReportsSummary: FC<{ rows: FeedbackReport[] }> = ({ rows }) => {
  const duplicates = useQuery({
    queryKey: ['FeedbackReportDuplicatesLeft', rows.map((row) => row.uuid)],
    queryFn: () => countDuplicatesLeft(rows),
  });
  const escalated = rows.filter((row) => row.issue_uuid).length;
  return (
    <div className="flex flex-col gap-2">
      <p>
        {rows.length === 1
          ? translate(
              'The feedback, its screenshot and page details are deleted for good.',
            )
          : translate(
              '{count} feedback reports, their screenshots and page details are deleted for good.',
              { count: rows.length },
            )}
      </p>
      {duplicates.isLoading ? (
        <p>{translate('Checking for duplicates…')}</p>
      ) : duplicates.isError ? (
        <p>
          {translate(
            'Reports marked as duplicates of these stay, without the link.',
          )}
        </p>
      ) : (
        duplicates.data > 0 && (
          <p>
            {translate(
              'Reports marked as duplicates of these stay, without the link: {count}.',
              { count: duplicates.data },
            )}
          </p>
        )
      )}
      {escalated > 0 && (
        <p>
          {translate(
            'Support requests created from these keep their copy of the comment and screenshot: {count}.',
            { count: escalated },
          )}
        </p>
      )}
    </div>
  );
};

/** Asks first, then deletes one report, or all of them in one request. */
export const useDeleteReports = (rows: FeedbackReport[], refetch) => {
  // Keyed on the UUIDs: a caller may pass a new array on every render.
  const key = rows.map((row) => row.uuid).join(',');
  const confirmation = useMemo(
    () => ({
      title:
        rows.length === 1
          ? translate('Delete feedback')
          : translate('Delete {count} feedback reports', {
              count: rows.length,
            }),
      body: <DeleteReportsSummary rows={rows} />,
      options: { forDeletion: true },
    }),

    [key],
  );
  return useManagedMutation<any, any, void>({
    mutationFn: () =>
      rows.length === 1
        ? feedbackReportsDestroy({ path: { uuid: rows[0].uuid } })
        : feedbackReportsBulkDelete({
            body: { uuids: rows.map((row) => row.uuid) },
          }),
    refetch,
    successMessage: translate('Feedback has been deleted.'),
    errorMessage: translate('Unable to delete feedback.'),
    confirmation,
  });
};
