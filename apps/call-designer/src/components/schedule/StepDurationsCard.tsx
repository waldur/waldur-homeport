import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  CallWorkflowStep,
  ProtectedCall,
  proposalProtectedCallsWorkflowStepsPartialUpdate,
  WorkflowDescription,
} from 'waldur-js-client';
import {
  getCallReadOnlyReason,
  parallelRowClass,
  stepGroupHeader,
} from 'waldur-proposals';
import { useManagedMutation } from 'waldur-shell';
import {
  AppLink,
  Badge,
  BaseButton,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardToolbar,
  NumberInput,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
} from 'waldur-ui';

import { roundStepsUrl } from '../../links';
import { durationStages, DurationRow, parseDuration } from '../../schedule';

/** A link out of the app, as the app's other pages draw one. */
const LINK_CLASSES =
  'inline-flex items-center gap-1 text-sm font-semibold text-brand';

/** The rounds that set the step's date themselves: one links to where its
 * dates are changed, several are named in a tooltip. */
const RoundOverrides = ({
  callUuid,
  row,
}: {
  callUuid: string;
  row: DurationRow;
}) => {
  if (!row.overrides.length) {
    return null;
  }
  const names = row.overrides
    .map((override) =>
      override.source === 'fixed'
        ? translate('{round}: fixed date', { round: override.roundName })
        : translate('{round}: own duration', { round: override.roundName }),
    )
    .join('\n');
  const label =
    row.overrides.length === 1
      ? translate('Own date in one round')
      : translate('Own date in {count} rounds', {
          count: row.overrides.length,
        });
  return (
    <Tooltip label={names}>
      {row.overrides.length === 1 ? (
        <AppLink
          to={roundStepsUrl(callUuid, row.overrides[0].roundUuid)}
          className={LINK_CLASSES}
          aria-label={names}
          data-testid="round-overrides"
        >
          {label}
          <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
        </AppLink>
      ) : (
        <span
          className="text-sm text-tertiary underline decoration-dotted"
          data-testid="round-overrides"
        >
          {label}
        </span>
      )}
    </Tooltip>
  );
};

const valueText = (value: number | null | undefined) =>
  value == null ? '' : String(value);

/**
 * How long each step of the evaluation takes, in every round that does not
 * set the step's date itself. Steps of a stage run together, so a stage
 * takes its longest step's time.
 */
export const StepDurationsCard = ({
  call,
  description,
  steps,
  countsWorkingDays,
  stepsFailed = false,
  readOnly,
  onSaved,
  onDirtyChange,
}: {
  call: ProtectedCall;
  description: WorkflowDescription;
  /** The call's steps, for the uuid each duration is saved under. */
  steps: Pick<CallWorkflowStep, 'uuid' | 'key'>[] | undefined;
  /** The steps could not be read: no duration can be saved. */
  stepsFailed?: boolean;
  countsWorkingDays: boolean;
  readOnly: boolean;
  onSaved(): Promise<void>;
  onDirtyChange(dirty: boolean): void;
}) => {
  const stages = useMemo(
    () => durationStages(description, steps),
    [description, steps],
  );
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const rows = stages.flatMap((stage) => stage.rows);
  const stageOf = useMemo(
    () =>
      new Map(
        stages.flatMap((stage, index) =>
          stage.rows.map((row) => [row, index] as const),
        ),
      ),
    [stages],
  );
  const stageKey = (row: DurationRow) => stageOf.get(row);
  const changedRows = rows.filter(
    (row) =>
      row.key in drafts &&
      parseDuration(drafts[row.key]) !== undefined &&
      parseDuration(drafts[row.key]) !== row.duration,
  );
  const invalid = rows.some(
    (row) => row.key in drafts && parseDuration(drafts[row.key]) === undefined,
  );
  // A draft that reads as the saved value, such as "05" for 5, is no change.
  const dirty = invalid || changedRows.length > 0;
  const canSave = !invalid && changedRows.length > 0;

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const save = useManagedMutation({
    mutationFn: async () => {
      const saved: string[] = [];
      try {
        for (const row of changedRows) {
          await proposalProtectedCallsWorkflowStepsPartialUpdate({
            path: { uuid: call.uuid, obj_uuid: row.uuid },
            body: { duration_in_days: parseDuration(drafts[row.key]) },
          });
          saved.push(row.key);
        }
      } catch (error) {
        // The steps saved before the failure stay saved: show them, and
        // keep only the rest to try again.
        if (saved.length) {
          await onSaved().catch(() => undefined);
          setDrafts((current) =>
            Object.fromEntries(
              Object.entries(current).filter(([key]) => !saved.includes(key)),
            ),
          );
        }
        throw error;
      }
    },
    // Drafts go once the saved durations are read back, so the old ones do
    // not show in between.
    refetch: async () => {
      await onSaved();
      setDrafts({});
    },
    successMessage: translate('The step durations have been updated.'),
    errorMessage: translate('Unable to update the step durations.'),
    closeModal: false,
  });

  const readOnlyReason = readOnly ? getCallReadOnlyReason(call) : undefined;
  // Why a duration cannot be changed while the call's steps are not known.
  const stepsReason = steps
    ? translate("This step is not among the call's steps.")
    : stepsFailed
      ? translate("The call's steps could not be loaded.")
      : translate("Loading the call's steps…");

  return (
    <Card bordered data-testid="step-durations">
      <CardHeader>
        <div>
          <CardTitle>{translate('Step durations')}</CardTitle>
          <CardDescription>
            {translate('For every round without dates of its own.')}
          </CardDescription>
          {stepsFailed && !steps ? (
            <p className="mt-1 text-sm text-danger" role="alert">
              {translate(
                "The call's steps could not be loaded, so durations cannot be changed. Reload the page to try again.",
              )}
            </p>
          ) : null}
        </div>
        {readOnly ? null : (
          <CardToolbar className="gap-2">
            <BaseButton
              variant="tertiary"
              size="sm"
              label={translate('Discard')}
              disabled={!dirty || save.isPending}
              disabledReason={
                dirty ? undefined : translate('Nothing has been changed.')
              }
              onClick={() => setDrafts({})}
            />
            <BaseButton
              size="sm"
              label={translate('Save durations')}
              pending={save.isPending}
              disabled={!canSave || save.isPending}
              disabledReason={
                invalid
                  ? translate('Enter a whole number of days, from 0.')
                  : canSave
                    ? undefined
                    : translate('Nothing has been changed.')
              }
              onClick={() => save.mutate(undefined)}
            />
          </CardToolbar>
        )}
      </CardHeader>
      <CardContent>
        {stages.length ? (
          <Table>
            <TableHeader>
              <TableRow divided={false}>
                <TableHead>{translate('Step')}</TableHead>
                <TableHead className="w-28 sm:w-48 sm:whitespace-nowrap">
                  {countsWorkingDays
                    ? translate('Duration (working days)')
                    : translate('Duration (days)')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stages.map((stage) =>
                stage.rows.map((row) => {
                  const draft = drafts[row.key];
                  const value = draft ?? valueText(row.duration);
                  const rowInvalid =
                    draft !== undefined && parseDuration(draft) === undefined;
                  // A duration row has no phase: all are the evaluation's.
                  const header = stepGroupHeader<
                    DurationRow & { phase?: null }
                  >(rows, rows.indexOf(row), stageKey, false);
                  return (
                    <Fragment key={row.key}>
                      {header ? (
                        <TableRow
                          data-slot="table-group-header"
                          hoverable={false}
                        >
                          <TableHead
                            colSpan={2}
                            scope="colgroup"
                            className="font-normal whitespace-normal"
                          >
                            {header}
                          </TableHead>
                        </TableRow>
                      ) : null}
                      <TableRow
                        hoverable={false}
                        className={parallelRowClass(rows, row, stageKey)}
                        data-testid={`duration-row-${row.key}`}
                      >
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-primary">{row.name}</span>
                            {row.critical && stage.rows.length > 1 ? (
                              <Badge variant="neutral" size="sm" shape="pill">
                                {translate('Longest in parallel')}
                              </Badge>
                            ) : null}
                            {row.conditional ? (
                              <Tooltip
                                label={translate(
                                  'The step runs only on some proposals; it is planned as if it runs.',
                                )}
                              >
                                <Badge variant="neutral" size="sm" shape="pill">
                                  {translate('If its condition holds')}
                                </Badge>
                              </Tooltip>
                            ) : null}
                            <RoundOverrides callUuid={call.uuid} row={row} />
                          </div>
                        </TableCell>
                        <TableCell>
                          <NumberInput
                            aria-label={translate('Duration of {step}', {
                              step: row.name,
                            })}
                            size="sm"
                            min={0}
                            step={1}
                            value={value}
                            placeholder={translate('None')}
                            invalid={rowInvalid}
                            disabled={readOnly || !row.uuid}
                            title={
                              readOnlyReason ??
                              (row.uuid ? undefined : stepsReason)
                            }
                            onValueChange={(next) =>
                              setDrafts((current) => {
                                const text = String(next);
                                if (text === valueText(row.duration)) {
                                  const { [row.key]: _dropped, ...rest } =
                                    current;
                                  return rest;
                                }
                                return { ...current, [row.key]: text };
                              })
                            }
                          />
                        </TableCell>
                      </TableRow>
                    </Fragment>
                  );
                }),
              )}
            </TableBody>
          </Table>
        ) : (
          <p className="text-sm text-tertiary">
            {translate('The call has no enabled evaluation steps.')}
          </p>
        )}
      </CardContent>
    </Card>
  );
};
