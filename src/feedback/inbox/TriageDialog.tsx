import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { Form } from 'react-final-form';
import {
  feedbackReportsList,
  feedbackReportsPartialUpdate,
  PatchedFeedbackReportTriageRequest,
  usersList,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import {
  CreatableSelectGroup,
  RadioGroup,
  SelectGroup,
  TextGroup,
} from '@/form';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { AsyncActionDialog } from '@/resource/actions/AsyncActionDialog';

import { getReportStateOptions } from '../labels';
import { FeedbackReport } from '../types';

export type TriageMode = 'state' | 'assign' | 'tags' | 'duplicate' | 'close';

const OPEN_STATES = ['new', 'triaged', 'planned'];

const getTitles = (): Record<TriageMode, string> => ({
  state: translate('Set state'),
  assign: translate('Assign'),
  tags: translate('Edit tags and note'),
  duplicate: translate('Mark as duplicate'),
  close: translate('Close with a reply'),
});

/** Staff and support, who are the ones a report can be assigned to. */
const getTriagers = () =>
  Promise.all(
    [{ is_staff: true }, { is_support: true }].map((query) =>
      usersList({ query: { ...query, page_size: 100 } }).then(
        ({ data }) => data,
      ),
    ),
  ).then(([staff, support]) =>
    [...staff, ...support].filter(
      (user, index, all) =>
        all.findIndex((item) => item.uuid === user.uuid) === index,
    ),
  );

const truncate = (text: string, length = 80) =>
  text.length > length ? `${text.slice(0, length)}…` : text;

/** One dialog per triage action; each changes a few fields of the report. */
export const TriageDialog: FC<{
  resolve: { resource: FeedbackReport; refetch; mode: TriageMode };
}> = ({ resolve: { resource: report, refetch, mode } }) => {
  const triagers = useQuery({
    queryKey: ['FeedbackTriagers'],
    queryFn: getTriagers,
    enabled: mode === 'assign',
  });
  const others = useQuery({
    queryKey: ['FeedbackReportsForDuplicate', report.uuid],
    queryFn: () =>
      feedbackReportsList({ query: { page_size: 100 } }).then(
        ({ data }) => data,
      ),
    enabled: mode === 'duplicate',
  });
  const query = { assign: triagers, duplicate: others }[mode];

  const mutation = useManagedMutation<any, any, any>({
    mutationFn: (values) => {
      const body: Record<TriageMode, () => PatchedFeedbackReportTriageRequest> =
        {
          state: () => ({ state: values.state.value }),
          assign: () => ({ assignee: values.assignee?.value ?? null }),
          tags: () => ({
            tags: values.tags ?? [],
            internal_note: values.internal_note ?? '',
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
        path: { uuid: report.uuid },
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
  const triagerOptions = (triagers.data ?? []).map((item) => ({
    value: item.uuid,
    label: item.full_name,
  }));
  const duplicateOptions = (others.data ?? [])
    .filter((item) => item.uuid !== report.uuid && item.state !== 'duplicate')
    .map((item) => ({
      value: item.uuid,
      label: `${item.user_full_name ?? ''}: ${truncate(item.comment)}`,
    }));

  const initialValues = {
    state:
      mode === 'close'
        ? ['done', 'wont_fix'].find((value) => value === report.state)
        : stateOptions.find((option) => option.value === report.state),
    assignee: triagerOptions.find((option) => option.value === report.assignee),
    tags: report.tags ?? [],
    internal_note: report.internal_note,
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
      initialValues={initialValues}
      render={({ handleSubmit, values }) => (
        <form onSubmit={handleSubmit}>
          <AsyncActionDialog
            title={getTitles()[mode]}
            loading={query?.isLoading}
            error={query?.error}
          >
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
            {mode === 'assign' && (
              <SelectGroup
                name="assignee"
                label={translate('Assignee')}
                options={triagerOptions}
                isClearable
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
                  spaceless
                />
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
