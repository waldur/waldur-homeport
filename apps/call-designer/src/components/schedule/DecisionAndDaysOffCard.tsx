import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { EditFieldProvider, NumberEditField } from 'waldur-form';
import { formatDate, translate } from 'waldur-i18n-runtime';
import {
  CallManagingOrganisation,
  NonWorkingPeriod,
  OrganisationDaysOff,
  PatchedProtectedCallRequest,
  ProtectedCall,
  proposalProtectedCallsPartialUpdate,
} from 'waldur-js-client';
import {
  cleanPeriods,
  countryName,
  formatWeekdays,
  getCallReadOnlyReason,
  PeriodsEditField,
} from 'waldur-proposals';
import { useManagedMutation } from 'waldur-shell';
import { AppLink, PropertyCard, PropertyItem, PropertyList } from 'waldur-ui';

import { workingCalendarUrl } from '../../links';

/** A link out of the app, as the app's other pages draw one. */
const LINK_CLASSES =
  'inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand';

/** The decision target: whole days from 1 to 3650, or empty for none. */
const validateTarget = (value: unknown) => {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const days = Number(value);
  return Number.isInteger(days) && days >= 1 && days <= 3650
    ? undefined
    : translate('Enter a whole number of days, from 1 to 3650.');
};

/** The PATCH body an edit dialog's values make: days off without the rows
 * left blank, in the order they fall. */
const callBody = (
  values: PatchedProtectedCallRequest,
): PatchedProtectedCallRequest =>
  'extra_non_working_days' in values
    ? {
        ...values,
        extra_non_working_days: cleanPeriods(
          values.extra_non_working_days as NonWorkingPeriod[],
        ).sort((a, b) => a.start.localeCompare(b.start)),
      }
    : values;

/** The organisation's working calendar in a few lines: what durations
 * count, and what it takes off. */
const CalendarSummary = ({
  organisation,
  daysOff,
}: {
  organisation: CallManagingOrganisation;
  daysOff: OrganisationDaysOff | undefined;
}) => {
  if (!organisation.count_working_days) {
    return <>{translate('Calendar days: days off do not move deadlines.')}</>;
  }
  const holidays = countryName(organisation.holiday_country);
  const closures = organisation.closures?.length ?? 0;
  const next = (daysOff?.days_off ?? []).find(
    (day) => day.kind !== 'weekend' && day.kind !== 'call',
  );
  const parts = [
    formatWeekdays(organisation.weekend_days),
    holidays
      ? translate('public holidays of {country}', { country: holidays })
      : null,
    closures === 1
      ? translate('one closure')
      : closures
        ? translate('{count} closures', { count: closures })
        : null,
  ].filter(Boolean);
  return (
    <div className="flex flex-col">
      <span>
        {translate('Working days, in {timezone}', {
          timezone: organisation.calendar_timezone || 'UTC',
        })}
      </span>
      {parts.length ? (
        <span className="text-tertiary">
          {translate('Off: {days}', { days: parts.join(', ') })}
        </span>
      ) : null}
      {next ? (
        <span className="text-tertiary">
          {translate('Next: {date} ({name})', {
            date: formatDate(next.date),
            name: next.name,
          })}
        </span>
      ) : null}
    </div>
  );
};

/**
 * What every round's dates are counted against: the call's decision target,
 * its organisation's working calendar, and the call's own days off.
 */
export const DecisionAndDaysOffCard = ({
  call,
  plannedDays,
  countsWorkingDays,
  organisation,
  daysOff,
  readOnly,
  onSaved,
}: {
  call: ProtectedCall;
  /** What the steps take along their longest path, in the call's unit. */
  plannedDays: number;
  countsWorkingDays: boolean;
  organisation: CallManagingOrganisation | undefined;
  daysOff: OrganisationDaysOff | undefined;
  readOnly: boolean;
  onSaved(): Promise<void>;
}) => {
  const { mutateAsync: update } = useManagedMutation({
    mutationFn: (values: PatchedProtectedCallRequest) =>
      proposalProtectedCallsPartialUpdate({
        path: { uuid: call.uuid },
        body: callBody(values),
      }),
    refetch: onSaved,
    successMessage: translate('The call has been updated.'),
    errorMessage: translate('Unable to update the call.'),
    closeModal: false,
  });

  // Only calendar days compare with the target: a working day is not one.
  const renderTarget = (target?: number | null) => {
    if (!target) {
      return null;
    }
    const comparison = countsWorkingDays
      ? null
      : plannedDays > target
        ? translate('The steps take {total} days, {over} more.', {
            total: plannedDays,
            over: plannedDays - target,
          })
        : translate('The steps take {total} days.', { total: plannedDays });
    return (
      <div className="flex flex-col">
        <span>{translate('{count} days', { count: target })}</span>
        {comparison ? (
          <span
            className={plannedDays > target ? 'text-warning' : 'text-tertiary'}
          >
            {comparison}
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <div data-testid="decision-and-days-off">
      <PropertyCard bordered title={translate('Decision and days off')}>
        <EditFieldProvider
          scope={call}
          callback={update}
          readOnlyReason={readOnly ? getCallReadOnlyReason(call) : undefined}
        >
          <PropertyList termWidth="md">
            <NumberEditField
              name="target_decision_days"
              label={translate('Target days from cut-off to decision')}
              description={translate(
                "How many days the evaluation is planned to take from a round's cut-off to its decision. A round with an allocation date uses that date instead.",
              )}
              step={1}
              validate={validateTarget}
              emptyValue={null}
              disabled={readOnly}
              renderValue={renderTarget}
            />
            <PropertyItem
              label={translate('Working calendar')}
              description={translate(
                "The managing organization's: it is changed on its own page.",
              )}
              actions={
                <AppLink
                  to={workingCalendarUrl(call.customer_uuid)}
                  className={LINK_CLASSES}
                  aria-label={translate('Open the working calendar')}
                >
                  {translate('Open')}
                  <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
                </AppLink>
              }
            >
              {organisation ? (
                <div data-testid="organisation-calendar">
                  <CalendarSummary
                    organisation={organisation}
                    daysOff={daysOff}
                  />
                </div>
              ) : null}
            </PropertyItem>
            <PeriodsEditField
              name="extra_non_working_days"
              label={translate("This call's days off")}
              description={
                organisation && !organisation.count_working_days
                  ? translate(
                      'Its organization counts calendar days, so these days do not move deadlines until it counts working days.',
                    )
                  : translate(
                      "Days this call does not work besides its organization's, such as a panel's break.",
                    )
              }
              dialogSize="lg"
              disabled={readOnly}
              labels={{
                add: translate('Add days off'),
                remove: translate('Remove these days off'),
                namePlaceholder: translate('Name, e.g. Panel break'),
              }}
            />
          </PropertyList>
        </EditFieldProvider>
      </PropertyCard>
    </div>
  );
};
