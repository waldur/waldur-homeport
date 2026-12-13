import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import classNames from 'classnames';
import { FC, useState } from 'react';
import { ProtectedCall } from 'waldur-js-client';

import { BaseButton, FormText, NativeSelect } from 'waldur-ui';

import { formatMonth } from '@/core/dateUtils';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import { CalendarFeedButton } from './CalendarFeedButton';
import { currentMonth, shiftMonth, useCallCalendar } from './callCalendar';
import { CallCalendarMonth } from './CallCalendarMonth';

/** A month of the call's dates across its rounds: openings, cut-offs,
 * decision dates, each step's due date and the panel meetings, on the
 * working calendar of the call's managing organization. */
export const CallCalendarTab: FC<{ call: ProtectedCall }> = ({ call }) => {
  const [month, setMonth] = useState(currentMonth);
  const [roundUuid, setRoundUuid] = useState('');
  const { data, error, isPlaceholderData, refetch } = useCallCalendar(
    call.uuid,
    month,
    roundUuid || undefined,
  );

  return (
    <div className="flex flex-col gap-4" data-testid="call-calendar">
      <div className="flex flex-wrap items-center gap-2">
        <BaseButton
          size="sm"
          variant="tertiary"
          aria-label={translate('Previous month')}
          iconNode={<CaretLeftIcon weight="bold" />}
          onClick={() => setMonth(shiftMonth(month, -1))}
        />
        <h3 className="m-0 min-w-40 text-center text-base font-semibold">
          {formatMonth(`${month}-01`)}
        </h3>
        <BaseButton
          size="sm"
          variant="tertiary"
          aria-label={translate('Next month')}
          iconNode={<CaretRightIcon weight="bold" />}
          onClick={() => setMonth(shiftMonth(month, 1))}
        />
        <BaseButton
          size="sm"
          variant="tertiary"
          label={translate('Today')}
          onClick={() => setMonth(currentMonth())}
          disabled={month === currentMonth()}
          disabledReason={translate('This month is shown.')}
        />
        {call.rounds.length > 1 ? (
          <NativeSelect
            size="sm"
            fit
            value={roundUuid}
            onChange={(event) => setRoundUuid(event.target.value)}
            aria-label={translate('Round')}
          >
            <option value="">{translate('All rounds')}</option>
            {call.rounds.map((round) => (
              <option key={round.uuid} value={round.uuid}>
                {round.name}
              </option>
            ))}
          </NativeSelect>
        ) : null}
        <div className="ms-auto">
          <CalendarFeedButton />
        </div>
      </div>
      {error ? (
        <LoadingErred loadData={refetch} />
      ) : !data ? (
        <LoadingSpinner />
      ) : (
        <>
          <div
            aria-busy={isPlaceholderData}
            className={classNames(
              'transition-opacity',
              isPlaceholderData && 'opacity-50',
            )}
          >
            <CallCalendarMonth
              data={data}
              month={month}
              showRound={!roundUuid && call.rounds.length > 1}
            />
          </div>
          <FormText as="p" data-testid="call-calendar-note">
            {data.calendar.count_working_days
              ? translate(
                  'Shaded days are not worked: weekends, public holidays and closures of the managing organization, and the call’s own days off. Deadlines fall at the end of a working day, {timezone} time.',
                  { timezone: data.calendar.timezone },
                )
              : translate(
                  'The managing organization counts durations in calendar days.',
                )}
          </FormText>
        </>
      )}
    </div>
  );
};
