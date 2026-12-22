import { CalendarCheckIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef } from 'react';
import { Form } from 'react-final-form';
import { RadioGroup, required, SubmitButton, TextGroup } from 'waldur-form';
import { formatDateTime, translate } from 'waldur-i18n-runtime';
import { ExpertAvailability } from 'waldur-js-client';
import { QueryState, SectionCard } from 'waldur-layout';
import {
  Badge,
  BaseButton,
  CloseDialogButton,
  ModalDialog,
  NoResult,
  useModal,
} from 'waldur-ui';

import {
  availabilityLabel,
  availabilityStatus,
  AvailabilityStatus,
  countUnanswered,
  isDecidedByOffice,
} from './availability';
import { useAnswerAvailability, useMyAvailability } from './queries';

const STATUS_VARIANT = {
  available: 'success',
  unavailable: 'neutral',
  unanswered: 'warning',
} as const;

interface AnswerValues {
  available: AvailabilityStatus;
  note?: string;
}

/** The expert's answer for one round, with a note for the call's managers. */
export const AvailabilityAnswerDialog = ({
  resolve: { row },
}: {
  resolve: { row: ExpertAvailability };
}) => {
  const mutation = useAnswerAvailability();
  const initialValues = useMemo<Partial<AnswerValues>>(
    () => ({
      available: row.expert_answer || undefined,
      note: row.expert_note || '',
    }),
    [row],
  );
  return (
    <Form<AnswerValues>
      initialValues={initialValues}
      onSubmit={(values) =>
        mutation.mutateAsync({ roundUuid: row.round_uuid, ...values })
      }
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Your availability')}
            subtitle={
              <>
                {translate('To evaluate proposals of {round} in {call}.', {
                  round: row.round_name,
                  call: row.call_name,
                })}
                {isDecidedByOffice(row) ? (
                  <span className="block" data-testid="decided-by-office">
                    {translate(
                      "The call's managers have decided you are {decision} for this cut-off. Your answer is kept, but does not change their decision.",
                      {
                        decision:
                          row.office_decision === 'available'
                            ? translate('available')
                            : translate('not available'),
                      },
                    )}
                  </span>
                ) : null}
              </>
            }
            iconNode={<CalendarCheckIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Save')}
                  variant="primary"
                />
              </>
            }
          >
            <RadioGroup
              name="available"
              label={translate('Are you available?')}
              required
              validate={required}
              options={[
                { value: 'available', label: translate('Available') },
                { value: 'unavailable', label: translate('Not available') },
              ]}
            />
            <TextGroup
              name="note"
              label={translate('Note')}
              description={translate(
                "Optional, for the call's managers: how many proposals you can take, or when you are away.",
              )}
              rows={3}
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};

const AvailabilityRow = ({ row }: { row: ExpertAvailability }) => {
  const { openDialog } = useModal();
  const status = availabilityStatus(row);
  const byOffice = isDecidedByOffice(row);
  return (
    <li
      data-testid="availability-row"
      className="flex flex-wrap items-start justify-between gap-3 border-b border-divider py-3 last:border-b-0"
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium text-primary">
          {row.call_name} · {row.round_name}
        </span>
        <span className="text-sm text-tertiary">
          {row.round_cutoff_time
            ? translate('Cut-off {date}', {
                date: formatDateTime(row.round_cutoff_time),
              })
            : translate('No cut-off')}
          {row.panels.length
            ? ` · ${row.panels
                .map((panel) =>
                  panel.is_chair
                    ? translate('{panel} (chair)', { panel: panel.name })
                    : panel.name,
                )
                .join(', ')}`
            : null}
        </span>
        {byOffice ? (
          <span className="text-sm text-tertiary" data-testid="office-decision">
            {translate("Decided by the call's managers")}
            {row.office_note ? `: ${row.office_note}` : ''}
            {row.expert_answer
              ? ` · ${translate('your answer: {answer}', {
                  answer: availabilityLabel(row.expert_answer),
                })}`
              : ''}
          </span>
        ) : row.expert_note ? (
          <span className="text-sm text-tertiary">{row.expert_note}</span>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={STATUS_VARIANT[status]} shape="pill">
          {availabilityLabel(status)}
        </Badge>
        <BaseButton
          size="sm"
          variant={row.expert_answer ? 'secondary' : 'primary'}
          label={
            row.expert_answer ? translate('Change answer') : translate('Answer')
          }
          onClick={() =>
            openDialog(AvailabilityAnswerDialog, {
              resolve: { row },
              size: 'md',
            })
          }
        />
      </div>
    </li>
  );
};

/** The section's id, and the hash that opens the page at it. */
export const AVAILABILITY_SECTION_ID = 'availability';

/**
 * A link to the section (the Tasks page's "Add a note on your profile")
 * opens the page at it. The app's router does not scroll to a hash, and the
 * section's rows load after it is drawn: it is scrolled to once they are
 * in, and only once, so a later read does not move the page.
 */
const useScrollToSection = (loaded: boolean) => {
  const done = useRef(false);
  useEffect(() => {
    if (!loaded || done.current) return;
    done.current = true;
    if (window.location.hash !== `#${AVAILABILITY_SECTION_ID}`) return;
    document
      .getElementById(AVAILABILITY_SECTION_ID)
      ?.scrollIntoView?.({ block: 'start' });
  }, [loaded]);
};

/**
 * Whether the expert is available to evaluate the coming cut-offs of the
 * calls whose panels they sit on (waldur/waldur-mastermind#1630). The
 * rapporteur picker of a call that needs availability offers only the
 * experts available for the round.
 */
export const AvailabilitySection = () => {
  const availability = useMyAvailability();
  const rows = availability.data ?? [];
  const unanswered = countUnanswered(rows);
  useScrollToSection(!availability.isLoading);
  return (
    <SectionCard
      id={AVAILABILITY_SECTION_ID}
      title={translate('Availability')}
      description={translate(
        "For the coming cut-offs of the calls whose panels you sit on. A decision of the call's managers counts over your answer.",
      )}
      actions={
        unanswered ? (
          <Badge variant="warning" shape="pill">
            {translate('{count} to answer', { count: unanswered })}
          </Badge>
        ) : null
      }
    >
      <QueryState
        query={{
          isLoading: availability.isLoading,
          isError: availability.isLoadingError,
          refetch: availability.refetch,
        }}
        errorTitle={translate('Could not load your availability')}
        isEmpty={!rows.length}
        empty={
          <NoResult
            icon={<CalendarCheckIcon weight="bold" size={24} />}
            title={translate('No cut-off asks for your availability')}
            message={translate(
              'A cut-off appears here once you sit on a panel of its call, until its results are out.',
            )}
            noAction
          />
        }
      >
        {() => (
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((row) => (
              <AvailabilityRow key={row.round_uuid} row={row} />
            ))}
          </ul>
        )}
      </QueryState>
    </SectionCard>
  );
};
