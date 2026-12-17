import { useQueryClient } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { FC, useCallback, useMemo } from 'react';
import {
  proposalProtectedCallsRoundsAdvanceWorkflowStep,
  proposalProtectedCallsRoundsApplySchedule,
  proposalProtectedCallsRoundsRetrieve,
  RoundSchedule,
  RoundScheduleStep,
  RoundStep,
} from 'waldur-js-client';

import { AlertItem, BaseButton } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { isMatrixChatEnabled } from '@/matrix/utils';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { StepDiscussionButton } from '@/proposals/discussions/StepDiscussionButton';
import { RoundScopedBadge } from '@/proposals/workflow/RoundScopedBadge';
import { callWorkflowDescriptionKey } from '@/proposals/workflow-description/queries';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import {
  attentionWarnings,
  roundScheduleKey,
  scheduleSourceLabel,
  scheduleWarningLabel,
  useRoundSchedule,
} from '../schedule/roundSchedule';

import { roundStepState, shownRoundDiscussions } from './roundSteps';

const OpenRoundStepDialog = lazyComponent(() =>
  import('./OpenRoundStepDialog').then((m) => ({
    default: m.OpenRoundStepDialog,
  })),
);
const RoundStepDueDateDialog = lazyComponent(() =>
  import('./RoundStepDueDateDialog').then((m) => ({
    default: m.RoundStepDueDateDialog,
  })),
);
const RoundStepScheduleDialog = lazyComponent(() =>
  import('../schedule/RoundStepScheduleDialog').then((m) => ({
    default: m.RoundStepScheduleDialog,
  })),
);

interface RoundStepsPanelProps {
  callUuid: string;
  round: { uuid: string; name: string };
  /** The call's managers open steps, set due dates and move proposals on. */
  canEdit: boolean;
  refetch(): void;
}

/**
 * The discussions of a step run once per round: one per panel on a call with
 * panels, listing those the viewer takes part in or oversees. While Matrix
 * chat is disabled, only the closed ones' records.
 */
const RoundStepDiscussions: FC<{ step: RoundStep; refetch(): void }> = ({
  step,
  refetch,
}) => {
  const discussions = shownRoundDiscussions(step, isMatrixChatEnabled());
  return discussions.length ? (
    <div className="flex flex-col items-start gap-1.5 mt-1.5 min-w-0 max-w-full">
      {discussions.map((discussion) => (
        <StepDiscussionButton
          key={discussion.panel_uuid ?? 'round'}
          discussion={discussion}
          target={{
            round_step_uuid: step.round_step_uuid,
            panel_uuid: discussion.panel_uuid,
          }}
          panelName={discussion.panel_name}
          refetch={refetch}
        />
      ))}
    </div>
  ) : null;
};

const AdvanceButton: FC<{
  callUuid: string;
  round: RoundStepsPanelProps['round'];
  step: RoundStep;
  refetch(): void;
}> = ({ callUuid, round, step, refetch }) => {
  const advance = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProtectedCallsRoundsAdvanceWorkflowStep({
        path: { uuid: callUuid, obj_uuid: round.uuid },
        body: { step_uuid: step.step_uuid },
      }),
    confirmation: {
      title: translate('Move proposals on'),
      body: translate(
        'Move the {count} proposal(s) waiting after {step} on to their next step?',
        { count: step.proposals_awaiting_advance, step: step.step_name },
      ),
    },
    successMessage: translate('The proposals have been moved on.'),
    errorMessage: translate('Unable to move the proposals on.'),
    refetch,
  });
  return (
    <BaseButton
      label={translate('Move on ({count})', {
        count: step.proposals_awaiting_advance,
      })}
      variant="tertiary"
      size="sm"
      pending={advance.isPending}
      onClick={() => advance.mutate()}
    />
  );
};

/** A step's planned due date in the round, where it comes from, and what
 * to look at; the round's own record of it when the schedule does not plan
 * it (a step after the award). */
const PlannedDueDate: FC<{
  step: RoundStep;
  planned?: RoundScheduleStep;
  timezone?: string;
}> = ({ step, planned, timezone }) => {
  // In the time zone of the working calendar, where deadlines end a
  // working day, as the timeline and the calendar show them.
  const inZone = (instant: string) =>
    formatDateTime(
      timezone ? DateTime.fromISO(instant).setZone(timezone) : instant,
    );
  if (!planned) {
    return <>{step.due_at ? inZone(step.due_at) : renderFieldOrDash(null)}</>;
  }
  const warnings = attentionWarnings(planned);
  return (
    <span className="flex flex-col" data-testid={`planned-due-${planned.key}`}>
      <span>
        {planned.due_at ? inZone(planned.due_at) : renderFieldOrDash(null)}
      </span>
      {planned.source ? (
        <span className="text-xs text-quaternary">
          {scheduleSourceLabel(planned.source)}
        </span>
      ) : null}
      {warnings.map((warning) => (
        <span key={warning} className="text-xs text-warning">
          {scheduleWarningLabel(warning)}
        </span>
      ))}
    </span>
  );
};

/** Running deadlines the schedule would now set differently, after the
 * working calendar changed: the call's managers move them in one go. */
const PendingScheduleChanges: FC<{
  callUuid: string;
  round: { uuid: string; name: string };
  schedule: RoundSchedule;
  canEdit: boolean;
  refetch(): void;
}> = ({ callUuid, round, schedule, canEdit, refetch }) => {
  const apply = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProtectedCallsRoundsApplySchedule({
        path: { uuid: callUuid, obj_uuid: round.uuid },
      }),
    confirmation: {
      title: translate('Apply the schedule'),
      body:
        schedule.pending_changes_count === 1
          ? translate(
              'Move the running deadline to the date the schedule now gives it? Its reminders are sent again.',
            )
          : translate(
              'Move {count} running deadlines to the dates the schedule now gives them? Their reminders are sent again.',
              { count: schedule.pending_changes_count },
            ),
    },
    successMessage: translate('The deadlines have been moved.'),
    errorMessage: translate('Unable to move the deadlines.'),
    invalidateQueries: [
      { queryKey: roundScheduleKey(callUuid, round.uuid) },
      { queryKey: callWorkflowDescriptionKey(callUuid) },
    ],
    refetch,
  });
  if (!schedule.pending_changes_count) return null;
  return (
    <AlertItem
      type="floating"
      variant="warning"
      className="mb-3"
      data-testid="pending-schedule-changes"
      title={
        schedule.pending_changes_count === 1
          ? translate('A running deadline differs from the schedule')
          : translate('{count} running deadlines differ from the schedule', {
              count: schedule.pending_changes_count,
            })
      }
      body={translate(
        'The working calendar changed after these steps started. Their deadlines stay as they are until they are applied.',
      )}
      actions={
        canEdit ? (
          <BaseButton
            label={translate('Apply the schedule')}
            variant="tertiary"
            size="sm"
            pending={apply.isPending}
            onClick={() => apply.mutate()}
          />
        ) : null
      }
    />
  );
};

/**
 * The call's steps in this round: when each is due here, how many proposals
 * stand before it, at it, and wait after it to be moved on; for a step run
 * once per round, whether it was opened and how many of its round reports are
 * in. The call's managers open such a step, set due dates per round and move
 * the round's proposals on together.
 */
export const RoundStepsPanel: FC<RoundStepsPanelProps> = ({
  callUuid,
  round,
  canEdit,
  refetch: parentRefetch,
}) => {
  const { openDialog } = useModal();
  const queryClient = useQueryClient();
  const { data: schedule } = useRoundSchedule(callUuid, round.uuid);
  const plannedByStep = useMemo(
    () =>
      new Map((schedule?.steps ?? []).map((step) => [step.step_uuid, step])),
    [schedule],
  );
  const fetchData = useCallback(
    () =>
      proposalProtectedCallsRoundsRetrieve({
        path: { uuid: callUuid, obj_uuid: round.uuid },
      }).then((response) => ({
        rows: response.data.round_steps,
        resultCount: response.data.round_steps.length,
      })),
    [callUuid, round.uuid],
  );
  const tableProps = useTable({
    table: `RoundSteps-${round.uuid}`,
    fetchData,
  });
  const refetch = useCallback(() => {
    tableProps.fetch();
    parentRefetch();
    queryClient.invalidateQueries({
      queryKey: roundScheduleKey(callUuid, round.uuid),
    });
  }, [tableProps.fetch, parentRefetch, queryClient, callUuid, round.uuid]);
  // A schedule change leaves the round's own row as it is: reloading the
  // rounds table would close this tab and show the round's details.
  const refreshSteps = useCallback(() => {
    tableProps.fetch();
    queryClient.invalidateQueries({
      queryKey: roundScheduleKey(callUuid, round.uuid),
    });
  }, [tableProps.fetch, queryClient, callUuid, round.uuid]);

  const rowActions = useCallback(
    ({ row: step }: { row: RoundStep }) => (
      <div className="flex flex-wrap justify-end gap-1.5">
        {step.round_scoped ? (
          <BaseButton
            label={
              step.opened_at
                ? translate('Open again')
                : translate('Open for round')
            }
            variant={step.opened_at ? 'tertiary' : 'primary'}
            size="sm"
            onClick={() =>
              openDialog(OpenRoundStepDialog, {
                resolve: { callUuid, round, step, refetch },
              })
            }
          />
        ) : null}
        {step.proposals_awaiting_advance ? (
          <AdvanceButton
            callUuid={callUuid}
            round={round}
            step={step}
            refetch={refetch}
          />
        ) : null}
        <BaseButton
          label={translate('Due date')}
          variant="tertiary"
          size="sm"
          onClick={() => {
            const planned = plannedByStep.get(step.step_uuid);
            if (planned && schedule) {
              openDialog(RoundStepScheduleDialog, {
                resolve: {
                  callUuid,
                  round,
                  schedule,
                  step: planned,
                  refetch: refreshSteps,
                },
              });
            } else {
              openDialog(RoundStepDueDateDialog, {
                resolve: { callUuid, round, step, refetch: refreshSteps },
              });
            }
          }}
        />
      </div>
    ),
    [
      callUuid,
      round,
      refetch,
      refreshSteps,
      openDialog,
      plannedByStep,
      schedule,
    ],
  );

  return (
    <>
      {schedule ? (
        <PendingScheduleChanges
          callUuid={callUuid}
          round={round}
          schedule={schedule}
          canEdit={canEdit}
          refetch={refreshSteps}
        />
      ) : null}
      <Table<RoundStep>
        {...tableProps}
        id={`round-steps-${round.uuid}`}
        title={translate('Steps')}
        hasActionBar={false}
        minHeight="auto"
        initialPageSize={5}
        verboseName={translate('steps')}
        emptyMessage={translate('The call has no enabled step.')}
        columns={[
          {
            title: translate('Step'),
            render: ({ row }) => (
              <span>
                <span className="text-primary">{row.step_name}</span>
                {row.round_scoped ? (
                  <RoundScopedBadge className="ms-1.5" />
                ) : null}
              </span>
            ),
            width: '30%',
            ellipsis: false,
          },
          {
            title: translate('Due in this round'),
            render: ({ row }) => (
              <PlannedDueDate
                step={row}
                planned={plannedByStep.get(row.step_uuid)}
                timezone={schedule?.calendar.timezone}
              />
            ),
            width: '20%',
            ellipsis: false,
          },
          {
            title: translate('Before / at the step'),
            render: ({ row }) => (
              <>
                {row.proposals_before_step} / {row.proposals_at_step}
              </>
            ),
            width: '15%',
          },
          {
            title: translate('State'),
            render: ({ row }) => (
              <>
                {roundStepState(row) || renderFieldOrDash(null)}
                <RoundStepDiscussions step={row} refetch={tableProps.fetch} />
              </>
            ),
            width: '35%',
            ellipsis: false,
          },
        ]}
        rowActions={canEdit ? rowActions : undefined}
      />
    </>
  );
};
