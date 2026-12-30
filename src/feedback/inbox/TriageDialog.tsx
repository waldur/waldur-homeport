import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { Form } from 'react-final-form';
import {
  feedbackReportsList,
  feedbackReportsPartialUpdate,
  PatchedFeedbackReportTriageRequest,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import {
  BooleanGroup,
  CreatableSelectGroup,
  RadioGroup,
  SelectGroup,
  TextGroup,
} from '@/form';
import { translate } from '@/i18n';
import { useBatchMutation } from '@/modal/useBatchMutation';
import { AsyncActionDialog } from '@/resource/actions/AsyncActionDialog';

import { getReportStateOptions } from '../labels';
import { FeedbackReport } from '../types';

export type TriageMode = 'state' | 'tags' | 'duplicate' | 'close';

const OPEN_STATES = ['new', 'triaged', 'planned'];

const getTitles = (): Record<TriageMode, string> => ({
  state: translate('Set state'),
  tags: translate('Edit tags and note'),
  duplicate: translate('Mark as duplicate'),
  close: translate('Close with a reply'),
});

const truncate = (text: string, length = 80) =>
  text.length > length ? `${text.slice(0, length)}…` : text;

/**
 * One dialog per triage action; each changes a few fields of the report, or
 * of every selected one (`rows`).
 */
export const TriageDialog: FC<{
  resolve: {
    resource?: FeedbackReport;
    rows?: FeedbackReport[];
    refetch;
    mode: TriageMode;
  };
}> = ({ resolve: { resource, rows = [resource], refetch, mode } }) => {
  const report = rows[0];
  // Only one report's screenshot can have been looked at.
  const withScreenshot = rows.length === 1 && Boolean(report.screenshot);
  const others = useQuery({
    queryKey: ['FeedbackReportsForDuplicate'],
    queryFn: () =>
      feedbackReportsList({ query: { page_size: 100 } }).then(
        ({ data }) => data,
      ),
    enabled: mode === 'duplicate',
  });

  const mutation = useBatchMutation<FeedbackReport>({
    rows,
    mutationFn: ({ uuid }, values) => {
      const body: Record<TriageMode, () => PatchedFeedbackReportTriageRequest> =
        {
          state: () => ({ state: values.state.value }),
          tags: () => ({
            tags: values.tags ?? [],
            internal_note: values.internal_note ?? '',
            // Only when changed here: the row's toggle may have set it since.
            ...(withScreenshot &&
              Boolean(values.screenshot_shareable) !==
                Boolean(report.screenshot_shareable) && {
                screenshot_shareable: Boolean(values.screenshot_shareable),
              }),
          }),
          duplicate: () => ({
            state: 'duplicate',
            duplicate_of: values.duplicate_of.value,
          }),
          close: () => ({
            state: values.state,
            resolution_message: values.resolution_message ?? '',
          }),
        };
      return feedbackReportsPartialUpdate({
        path: { uuid },
        body: body[mode](),
      });
    },
    successMessage: translate('Feedback has been updated.'),
    errorMessage: translate('Unable to update feedback.'),
    refetch,
  });

  const stateOptions = getReportStateOptions().filter((option) =>
    OPEN_STATES.includes(option.value),
  );
  const duplicateOptions = (others.data ?? [])
    .filter(
      (item) =>
        !rows.some((row) => row.uuid === item.uuid) &&
        item.state !== 'duplicate',
    )
    .map((item) => ({
      value: item.uuid,
      label: `${item.user_full_name ?? ''}: ${truncate(item.comment)}`,
    }));

  // Several reports start from empty fields, not from the first one's.
  const initialValues = rows.length === 1 && {
    state:
      mode === 'close'
        ? ['done', 'wont_fix'].find((value) => value === report.state)
        : stateOptions.find((option) => option.value === report.state),
    tags: report.tags ?? [],
    internal_note: report.internal_note,
    screenshot_shareable: report.screenshot_shareable,
    resolution_message: report.resolution_message,
    duplicate_of: duplicateOptions.find(
      (option) => option.value === report.duplicate_of,
    ),
  };

  return (
    <Form
      onSubmit={(values) =>
        mutation.mutateAsync(values).catch(() => {
          /* error handled by useManagedMutation */
        })
      }
      initialValues={initialValues || undefined}
      render={({ handleSubmit, values }) => (
        <form onSubmit={handleSubmit}>
          <AsyncActionDialog
            title={getTitles()[mode]}
            loading={others.isLoading}
            error={others.error}
          >
            {rows.length > 1 && (
              <p className="text-quaternary">
                {translate('Applies to {count} selected reports.', {
                  count: rows.length,
                })}
              </p>
            )}
            {mode === 'state' && (
              <SelectGroup
                name="state"
                label={translate('State')}
                description={translate(
                  'To close it, use “Close with a reply” or “Mark as duplicate”.',
                )}
                options={stateOptions}
                validate={required}
                required
                spaceless
              />
            )}
            {mode === 'tags' && (
              <>
                <CreatableSelectGroup
                  name="tags"
                  label={translate('Tags')}
                  // With the tags typed in, so they stay in the list.
                  options={[
                    ...new Set([
                      ...(report.tags ?? []),
                      ...(values.tags ?? []),
                    ]),
                  ].map((tag) => ({ value: tag, label: tag }))}
                  isMulti
                  // As option objects, not simpleValue: that matches the value
                  // against the options, so a tag typed in would not show.
                  format={(value: string[] = []) =>
                    value.map((tag) => ({ value: tag, label: tag }))
                  }
                  parse={(options: { value: string }[] | null) =>
                    (options ?? [])
                      .map((option) => option.value.trim())
                      .filter(Boolean)
                  }
                />
                <TextGroup
                  name="internal_note"
                  label={translate('Internal note')}
                  description={translate('Staff and support only.')}
                  spaceless={!withScreenshot}
                />
                {withScreenshot && (
                  <BooleanGroup
                    name="screenshot_shareable"
                    label={translate('Screenshot OK to share')}
                    description={translate(
                      'Exports include only screenshots marked so. Check that it shows no personal data first.',
                    )}
                    spaceless
                  />
                )}
              </>
            )}
            {mode === 'duplicate' && (
              <SelectGroup
                name="duplicate_of"
                label={translate('Duplicate of')}
                description={translate(
                  'The report is closed as a duplicate of the one you pick.',
                )}
                options={duplicateOptions}
                validate={required}
                required
                spaceless
              />
            )}
            {mode === 'close' && (
              <>
                <RadioGroup
                  name="state"
                  label={translate('Outcome')}
                  choices={[
                    { value: 'done', label: translate('Done') },
                    { value: 'wont_fix', label: translate("Won't fix") },
                  ]}
                  validate={required}
                  required
                />
                <TextGroup
                  name="resolution_message"
                  label={translate('Reply to the author')}
                  description={translate('Shown in their “My feedback” list.')}
                  spaceless
                />
              </>
            )}
          </AsyncActionDialog>
        </form>
      )}
    />
  );
};
