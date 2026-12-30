import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { Form } from 'react-final-form';
import { feedbackReportsCount, feedbackReportsExport } from 'waldur-js-client';

import { fetchResultCount } from '@/core/api';
import { OWN_ERROR_STATE } from '@/core/queryRetry';
import { BooleanGroup, FormGroup, RadioGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { saveFile } from '@/table/exporters/saveFile';

import { FeedbackReport } from '../types';

import {
  EXPORT_DEFAULTS,
  ExportFormValues,
  ExportSelection,
  getExportFileName,
  getExportRequest,
  MAX_EXPORT,
} from './exportReports';

interface ExportCounts {
  reports: number;
  screenshots: number;
}

/** The picked rows carry their screenshot and its flag: nothing to fetch. */
const countRows = (rows: FeedbackReport[]): ExportCounts => ({
  reports: rows.length,
  screenshots: rows.filter((row) => row.screenshot && row.screenshot_shareable)
    .length,
});

/**
 * How many reports and shareable screenshots the package would hold. A filter
 * is counted on the server each time the dialog opens, as the last look at
 * what leaves; not again on focus, which would block Export while it reloads,
 * and a failed count shows in the dialog instead of leaving the page.
 */
const useExportCounts = (selection: ExportSelection) => {
  const filter = 'filter' in selection ? selection.filter : undefined;
  const query = useQuery({
    queryKey: ['FeedbackReportsExportCounts', filter],
    queryFn: async (): Promise<ExportCounts> => {
      const [reports, screenshots] = await Promise.all([
        feedbackReportsCount({ query: filter }).then(fetchResultCount),
        feedbackReportsCount({
          query: {
            ...filter,
            has_screenshot: true,
            screenshot_shareable: true,
          },
        }).then(fetchResultCount),
      ]);
      return { reports, screenshots };
    },
    enabled: Boolean(filter),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    meta: OWN_ERROR_STATE,
  });
  if ('rows' in selection) {
    return { data: countRows(selection.rows), counting: false, error: null };
  }
  // Pending also covers a count paused while the browser is offline.
  return {
    data: query.data,
    counting: query.isPending || query.isFetching,
    error: query.error,
  };
};

const getSummary = (
  { reports, screenshots }: ExportCounts,
  values: ExportFormValues,
) => {
  if (!reports) return translate('No reports to export.');
  if (reports > MAX_EXPORT) {
    return translate(
      '{count} reports match. A package holds at most {max}: narrow the selection.',
      { count: reports, max: MAX_EXPORT },
    );
  }
  const reportCount =
    reports === 1
      ? translate('1 report')
      : translate('{count} reports', { count: reports });
  if (values.screenshots === 'none') {
    return translate('{reports}, without screenshots.', {
      reports: reportCount,
    });
  }
  return translate('{reports}, with {screenshots} marked as OK to share.', {
    reports: reportCount,
    screenshots:
      screenshots === 1
        ? translate('1 screenshot')
        : translate('{count} screenshots', { count: screenshots }),
  });
};

/**
 * Downloads reports as a zip to share outside the deployment: the server
 * leaves out or replaces who sent them, as the options say.
 */
export const ExportReportsDialog: FC<{
  resolve: { selection: ExportSelection };
}> = ({ resolve: { selection } }) => {
  const counts = useExportCounts(selection);
  const mutation = useManagedMutation({
    mutationFn: async (values: ExportFormValues) => {
      const response = await feedbackReportsExport({
        ...getExportRequest(values, selection),
        parseAs: 'blob',
      });
      saveFile(response.data as Blob, getExportFileName());
      return response;
    },
    successMessage: translate('Feedback has been exported.'),
    errorMessage: translate('Unable to export feedback.'),
  });
  const tooMany = (counts.data?.reports ?? 0) > MAX_EXPORT;
  const empty = counts.data?.reports === 0;
  // Without the numbers the server still refuses what it cannot build.
  const { counting } = counts;
  const blockedReason = counting
    ? translate('Counting reports…')
    : tooMany
      ? translate('Select at most {max} reports.', { max: MAX_EXPORT })
      : empty
        ? translate('No reports to export.')
        : undefined;

  return (
    <Form<ExportFormValues>
      onSubmit={(values) =>
        mutation.mutateAsync(values).catch(() => {
          /* error handled by useManagedMutation */
        })
      }
      initialValues={EXPORT_DEFAULTS}
      render={({ handleSubmit, submitting, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Export feedback')}
            subtitle={translate(
              'A zip with the reports as JSON and CSV, the screenshots marked as OK to share, and a description of what it holds.',
            )}
            footer={
              <>
                <div className="min-w-dialog-action">
                  <CloseDialogButton
                    label={translate('Cancel')}
                    className="w-full"
                  />
                </div>
                <div className="min-w-dialog-action">
                  <SubmitButton
                    submitting={submitting || mutation.isPending}
                    disabled={Boolean(blockedReason)}
                    disabledReason={blockedReason}
                    label={translate('Export')}
                    className="w-full"
                  />
                </div>
              </>
            }
          >
            <p
              className={tooMany || empty ? 'text-danger' : 'text-tertiary'}
              data-testid="export-summary"
            >
              {counting
                ? translate('Counting reports…')
                : counts.error
                  ? translate(
                      'Unable to count reports. The export still checks the selection.',
                    )
                  : getSummary(counts.data, values)}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
              <RadioGroup
                name="author"
                label={translate('Author')}
                choices={[
                  { value: 'pseudonym', label: translate('User 1, User 2…') },
                  { value: 'drop', label: translate('Leave out') },
                ]}
              />
              <RadioGroup
                name="organizations"
                label={translate('Organizations')}
                choices={[
                  {
                    value: 'pseudonym',
                    label: translate('Organization 1, Organization 2…'),
                  },
                  { value: 'drop', label: translate('Leave out') },
                  { value: 'keep', label: translate('Keep names') },
                ]}
              />
            </div>
            <RadioGroup
              name="comment"
              label={translate('Comment')}
              choices={[
                {
                  value: 'scrub',
                  label: translate('Replace personal data'),
                  description: translate(
                    'Emails, phone numbers, IP addresses, UUIDs, the author’s name and their organizations. Best effort: read the comments before sharing.',
                  ),
                },
                { value: 'as_written', label: translate('As written') },
              ]}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
              <RadioGroup
                name="screenshots"
                label={translate('Screenshots')}
                choices={[
                  {
                    value: 'shareable',
                    label: translate('Those marked as OK to share'),
                  },
                  { value: 'none', label: translate('None') },
                ]}
              />
              <RadioGroup
                name="timestamps"
                label={translate('When sent')}
                choices={[
                  { value: 'date', label: translate('Date') },
                  { value: 'datetime', label: translate('Date and time') },
                ]}
              />
            </div>
            <FormGroup label={translate('Also include')} spaceless>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
                <BooleanGroup
                  name="internal_note"
                  label={translate('Internal note')}
                />
                <BooleanGroup name="assignee" label={translate('Assignee')} />
                <BooleanGroup
                  name="resolution_message"
                  label={translate('Reply to the author')}
                />
                <BooleanGroup
                  name="sentry_event_id"
                  label={translate('Sentry event ID')}
                />
              </div>
            </FormGroup>
          </ModalDialog>
        </form>
      )}
    />
  );
};
