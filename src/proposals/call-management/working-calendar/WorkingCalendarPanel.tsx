import { CalendarSlashIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FunctionComponent } from 'react';
import {
  CallManagingOrganisation,
  NonWorkingPeriod,
  PatchedCallManagingOrganisationRequest,
  callManagingOrganisationsPartialUpdate,
  callManagingOrganisationsRetrieve,
} from 'waldur-js-client';

import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
  FormText,
  PropertyList,
} from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import {
  BooleanEditField,
  EditFieldProvider,
  StringEditField,
} from '@/form/editFields';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useCustomer, useUser } from '@/workspace/hooks';
import { checkIsOwnerOrStaff } from '@/workspace/selectors';

import {
  DatesEditField,
  HolidayCountryEditField,
  PeriodsEditField,
  TimezoneEditField,
  WeekdaysEditField,
} from './workingCalendarFields';

const UpcomingDaysOffDialog = lazyComponent(() =>
  import('./UpcomingDaysOffDialog').then((module) => ({
    default: module.UpcomingDaysOffDialog,
  })),
);

const CALENDAR_FIELDS = [
  'count_working_days',
  'weekend_days',
  'holiday_country',
  'holiday_subdivision',
  'closures',
  'working_holidays',
  'calendar_timezone',
] as const;

/** The PATCH body an edit field's values make: only the calendar's fields,
 * a cleared country as none, and the rows left half-filled dropped. */
export const calendarBody = (
  values: Partial<CallManagingOrganisation>,
): PatchedCallManagingOrganisationRequest => {
  const body: PatchedCallManagingOrganisationRequest = {};
  for (const field of CALENDAR_FIELDS) {
    if (field in values) {
      (body as any)[field] = values[field];
    }
  }
  if ('holiday_country' in body) {
    body.holiday_country = body.holiday_country || '';
    if (!body.holiday_country) {
      body.holiday_subdivision = '';
    }
  }
  if ('holiday_subdivision' in body) {
    body.holiday_subdivision = (body.holiday_subdivision || '')
      .trim()
      .toUpperCase();
  }
  if (body.closures) {
    body.closures = (body.closures as NonWorkingPeriod[])
      .filter((period) => period.start)
      .map((period) => ({
        start: period.start,
        end: period.end || null,
        name: (period.name || '').trim(),
      }));
  }
  if (body.working_holidays) {
    body.working_holidays = body.working_holidays.filter(Boolean);
  }
  return body;
};

export const WorkingCalendarPanel: FunctionComponent = () => {
  const customer = useCustomer();
  const user = useUser();
  const { openDialog } = useModal();
  const uuid = customer.call_managing_organization_uuid;
  // Its owners change it, as the backend lets them; the organization's
  // other call workers read it.
  const canEdit = checkIsOwnerOrStaff(customer, user);
  const {
    data: organization,
    error,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['callManagingOrganization', uuid, 'calendar'],
    queryFn: () =>
      callManagingOrganisationsRetrieve({ path: { uuid } }).then(
        (response) => response.data,
      ),
    enabled: Boolean(uuid),
  });

  const update = async (values: Partial<CallManagingOrganisation>) => {
    await callManagingOrganisationsPartialUpdate({
      path: { uuid },
      body: calendarBody(values),
    });
    await refetch();
  };

  return (
    <Card bordered>
      <CardHeader>
        <CardTitle as="div">
          <h3 className="me-1.5">{translate('Working calendar')}</h3>
          {isLoading && <LoadingSpinner />}
        </CardTitle>
        <CardToolbar>
          <BaseButton
            size="sm"
            variant="tertiary"
            label={translate('Upcoming days off')}
            iconNode={<CalendarSlashIcon weight="bold" />}
            onClick={() =>
              openDialog(UpcomingDaysOffDialog, {
                size: 'lg',
                resolve: { organizationUuid: uuid },
              })
            }
            disabled={!uuid}
            disabledReason={translate(
              'The organization does not manage calls.',
            )}
          />
        </CardToolbar>
      </CardHeader>
      <CardContent>
        <FormText as="p" className="mb-4">
          {translate(
            "How the deadlines of this organization's calls count. Counting working days skips weekends, public holidays and closures, and a deadline falls at the end of a working day in the organization's time zone. A call can add days off of its own.",
          )}
        </FormText>
        {error ? (
          <LoadingErred loadData={refetch} />
        ) : organization ? (
          <EditFieldProvider scope={organization} callback={update}>
            <PropertyList hideActions={!canEdit}>
              <BooleanEditField
                name="count_working_days"
                label={translate('Count working days')}
                description={translate(
                  'Off: step durations are calendar days from the moment a step starts.',
                )}
              />
              <WeekdaysEditField
                name="weekend_days"
                label={translate('Weekend days')}
                description={translate('Weekdays that are not worked.')}
              />
              <HolidayCountryEditField
                name="holiday_country"
                label={translate('Public holidays of')}
                description={translate(
                  'The country whose public holidays are not worked. Leave empty for none.',
                )}
                emptyValue=""
              />
              <StringEditField
                name="holiday_subdivision"
                label={translate('Region')}
                description={translate(
                  "Code of the country's region whose own public holidays count too, e.g. BY for Bavaria. Leave empty for the national holidays only.",
                )}
                disabled={!organization.holiday_country}
                warnTooltip={
                  organization.holiday_country
                    ? undefined
                    : translate('Choose a country first.')
                }
              />
              <PeriodsEditField
                name="closures"
                label={translate('Closures')}
                description={translate(
                  'Days the organization does not work besides weekends and public holidays, such as a winter closure.',
                )}
                dialogSize="lg"
              />
              <DatesEditField
                name="working_holidays"
                label={translate('Public holidays worked')}
                description={translate(
                  'Public holidays the organization works anyway.',
                )}
              />
              <TimezoneEditField
                name="calendar_timezone"
                label={translate('Time zone')}
                description={translate(
                  'A deadline counted in working days ends at the end of the working day here.',
                )}
                isSearchable
                isClearable={false}
                required
              />
            </PropertyList>
          </EditFieldProvider>
        ) : null}
      </CardContent>
    </Card>
  );
};
