import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { FC, useState } from 'react';
import {
  DayOff,
  callManagingOrganisationsDaysOffRetrieve,
} from 'waldur-js-client';

import { AlertItem, FormText, Switch } from 'waldur-ui';

import { formatDate, parseCalendarDate } from '@/core/dateUtils';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { getDateLocale } from '@/i18n/LanguageUtilsService';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { NoResult } from '@/navigation/header/search/NoResult';
import { SimpleTable } from '@/table/SimpleTable';

/** The kind of a day off, as the table names it. */
export const dayOffKind = (kind: DayOff['kind']): string =>
  ({
    public_holiday: translate('Public holiday'),
    closure: translate('Closure'),
    weekend: translate('Weekend'),
    call: translate("Call's own day off"),
  })[kind] ?? kind;

/** The day with its weekday, e.g. "Fri, 25 Dec 2026". */
export const formatDayOff = (date: string): string =>
  parseCalendarDate(date).toLocaleString(DateTime.DATE_MED_WITH_WEEKDAY, {
    locale: getDateLocale(),
  });

const COLUMNS = [
  {
    title: translate('Date'),
    render: ({ row }: { row: DayOff }) => <>{formatDayOff(row.date)}</>,
    className: 'whitespace-nowrap',
  },
  {
    title: translate('Kind'),
    render: ({ row }: { row: DayOff }) => <>{dayOffKind(row.kind)}</>,
  },
  {
    // A weekend's name is its weekday, which the date already gives.
    title: translate('Name'),
    render: ({ row }: { row: DayOff }) => (
      <>{row.kind === 'weekend' ? '' : row.name}</>
    ),
  },
];

export const UpcomingDaysOffDialog: FC<{
  resolve: { organizationUuid: string };
}> = ({ resolve: { organizationUuid } }) => {
  const [includeWeekends, setIncludeWeekends] = useState(false);
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: [
      'callManagingOrganization',
      organizationUuid,
      'daysOff',
      includeWeekends,
    ],
    queryFn: () =>
      callManagingOrganisationsDaysOffRetrieve({
        path: { uuid: organizationUuid },
        query: { include_weekends: includeWeekends },
      }).then((response) => response.data),
  });

  return (
    <ModalDialog
      title={translate('Upcoming days off')}
      subtitle={
        data
          ? translate('{start} to {end}, in {timezone}.', {
              start: formatDate(data.start),
              end: formatDate(data.end),
              timezone: data.timezone,
            })
          : undefined
      }
      footer={<CloseDialogButton label={translate('Done')} />}
    >
      <div className="flex flex-col gap-4">
        <FormText as="p">
          {translate(
            "The days a deadline counted in working days skips: closures and public holidays, less those the organization works. A call's own days off are on its calendar.",
          )}
        </FormText>
        <Switch
          label={translate('Include weekends')}
          checked={includeWeekends}
          onCheckedChange={setIncludeWeekends}
        />
        {data && !data.count_working_days ? (
          <AlertItem
            variant="warning"
            title={translate(
              'Count working days is off, so deadlines do not skip these days yet.',
            )}
          />
        ) : null}
        {isLoading ? (
          <LoadingSpinner />
        ) : error ? (
          <LoadingErred loadData={refetch} />
        ) : data?.days_off.length ? (
          <div className="max-h-[60vh] overflow-y-auto">
            <SimpleTable<DayOff>
              columns={COLUMNS}
              rows={data.days_off}
              rowKey="date"
            />
          </div>
        ) : (
          <NoResult
            noAction
            title={translate('No days off')}
            message={translate(
              'The organization works every day in the coming year besides its weekends.',
            )}
          />
        )}
      </div>
    </ModalDialog>
  );
};
