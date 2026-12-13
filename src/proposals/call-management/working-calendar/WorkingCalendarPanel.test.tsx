import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callManagingOrganisationsDaysOffRetrieve,
  callManagingOrganisationsRetrieve,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { useCustomer, useUser } from '@/workspace/hooks';

import {
  UpcomingDaysOffDialog,
  dayOffKind,
  formatDayOff,
} from './UpcomingDaysOffDialog';
import {
  DatesField,
  PeriodsField,
  WeekdaysField,
  countryName,
  formatPeriod,
  formatWeekdays,
} from './workingCalendarFields';
import { WorkingCalendarPanel, calendarBody } from './WorkingCalendarPanel';

const ORGANIZATION = {
  uuid: 'org-uuid',
  count_working_days: true,
  weekend_days: [5, 6],
  holiday_country: 'LU',
  holiday_subdivision: '',
  closures: [
    { start: '2026-12-28', end: '2026-12-31', name: 'Winter closure' },
  ],
  working_holidays: ['2027-06-23'],
  calendar_timezone: 'Europe/Luxembourg',
};

describe('WorkingCalendarPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCustomer).mockReturnValue({
      uuid: 'customer-uuid',
      call_managing_organization_uuid: 'org-uuid',
    } as any);
    vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
    vi.mocked(callManagingOrganisationsRetrieve).mockResolvedValue({
      data: ORGANIZATION,
    } as any);
  });

  it("shows the organization's calendar", async () => {
    renderWithProviders(<WorkingCalendarPanel />);
    expect(await screen.findByText('Saturday, Sunday')).toBeInTheDocument();
    expect(callManagingOrganisationsRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'org-uuid' },
    });
    expect(screen.getByText(/Winter closure/)).toBeInTheDocument();
    expect(screen.getByText('Luxembourg')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Edit Time zone' }),
    ).toBeInTheDocument();
    // A region needs a country; this one has one.
    expect(screen.getByRole('button', { name: 'Edit Region' })).toBeEnabled();
  });

  it('shows a dash for no closures, as for the other empty rows', async () => {
    vi.mocked(callManagingOrganisationsRetrieve).mockResolvedValue({
      data: { ...ORGANIZATION, closures: [], working_holidays: [] },
    } as any);
    renderWithProviders(<WorkingCalendarPanel />);
    await screen.findByText('Saturday, Sunday');
    // Region, closures and worked holidays.
    expect(screen.getAllByText('—')).toHaveLength(3);
  });
});

describe('WorkingCalendarPanel for a call worker who is not an owner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCustomer).mockReturnValue({
      uuid: 'customer-uuid',
      call_managing_organization_uuid: 'org-uuid',
    } as any);
    // A call organiser: no owner role on the organization.
    vi.mocked(useUser).mockReturnValue({
      permissions: [
        {
          customer_uuid: 'customer-uuid',
          scope_type: 'call_organizer',
          role_name: 'CALL.ORGANIZER',
        },
      ],
    } as any);
    vi.mocked(callManagingOrganisationsRetrieve).mockResolvedValue({
      data: ORGANIZATION,
    } as any);
  });

  it('shows the calendar without edit buttons', async () => {
    renderWithProviders(<WorkingCalendarPanel />);
    expect(await screen.findByText('Saturday, Sunday')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit Time zone' }),
    ).not.toBeInTheDocument();
  });

  it('opens the upcoming days off', async () => {
    const user = userEvent.setup();
    renderWithProviders(<WorkingCalendarPanel />);
    await user.click(
      await screen.findByRole('button', { name: 'Upcoming days off' }),
    );
    expect(vi.mocked(useModal)().openDialog).toHaveBeenCalledWith(
      expect.anything(),
      { size: 'lg', resolve: { organizationUuid: 'org-uuid' } },
    );
  });
});

describe('UpcomingDaysOffDialog', () => {
  const DAYS_OFF = {
    count_working_days: true,
    timezone: 'Europe/Luxembourg',
    start: '2026-12-12',
    end: '2027-12-12',
    days_off: [
      { date: '2026-12-25', kind: 'public_holiday', name: 'Christmas Day' },
      { date: '2026-12-28', kind: 'closure', name: 'Winter closure' },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(callManagingOrganisationsDaysOffRetrieve).mockResolvedValue({
      data: DAYS_OFF,
    } as any);
  });

  const render = () =>
    renderWithProviders(
      <UpcomingDaysOffDialog resolve={{ organizationUuid: 'org-uuid' }} />,
    );

  it('lists the days off of the coming year, weekends left out', async () => {
    render();
    expect(await screen.findByText('Christmas Day')).toBeInTheDocument();
    expect(screen.getByText('Fri, 25 Dec 2026')).toBeInTheDocument();
    expect(screen.getByText('Closure')).toBeInTheDocument();
    expect(
      screen.getByText('12 Dec 2026 to 12 Dec 2027, in Europe/Luxembourg.'),
    ).toBeInTheDocument();
    expect(callManagingOrganisationsDaysOffRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'org-uuid' },
      query: { include_weekends: false },
    });
    expect(
      screen.queryByText(/Count working days is off/),
    ).not.toBeInTheDocument();
  });

  it('asks for the weekends when switched on', async () => {
    const user = userEvent.setup();
    render();
    await screen.findByText('Christmas Day');
    await user.click(
      screen.getByRole('checkbox', { name: 'Include weekends' }),
    );
    expect(callManagingOrganisationsDaysOffRetrieve).toHaveBeenLastCalledWith({
      path: { uuid: 'org-uuid' },
      query: { include_weekends: true },
    });
  });

  it('warns that the days are not skipped while counting is off', async () => {
    vi.mocked(callManagingOrganisationsDaysOffRetrieve).mockResolvedValue({
      data: { ...DAYS_OFF, count_working_days: false, days_off: [] },
    } as any);
    render();
    expect(
      await screen.findByText(/Count working days is off/),
    ).toBeInTheDocument();
    expect(screen.getByText('No days off')).toBeInTheDocument();
  });

  it('names the kind and the day', () => {
    expect(dayOffKind('public_holiday')).toBe('Public holiday');
    expect(formatDayOff('2027-01-01')).toBe('Fri, 1 Jan 2027');
  });
});

describe('calendarBody', () => {
  it('sends only the calendar, a cleared country as none', () => {
    expect(
      calendarBody({
        holiday_country: null,
        holiday_subdivision: 'by',
        max_active_proposals_per_applicant: 3,
      } as any),
    ).toEqual({ holiday_country: '', holiday_subdivision: '' });
    expect(calendarBody({ holiday_subdivision: ' by ' })).toEqual({
      holiday_subdivision: 'BY',
    });
  });

  it('drops rows left without a date', () => {
    expect(
      calendarBody({
        closures: [
          { start: '2026-12-28', end: '', name: ' Winter ' },
          { start: '', end: null, name: 'unfinished' },
        ],
        working_holidays: ['2027-06-23', ''],
      }),
    ).toEqual({
      closures: [{ start: '2026-12-28', end: null, name: 'Winter' }],
      working_holidays: ['2027-06-23'],
    });
  });
});

describe('working calendar fields', () => {
  const input = (value) => ({ name: 'field', value, onChange: vi.fn() });

  it('names the weekend days, Monday first', () => {
    expect(formatWeekdays([6, 4])).toBe('Friday, Sunday');
    expect(formatWeekdays([])).toBeNull();
  });

  it('names the country, or keeps a code it does not know', () => {
    expect(countryName('LU')).toBe('Luxembourg');
    expect(countryName('not a code')).toBe('not a code');
    expect(countryName('')).toBeNull();
  });

  it('names a closure by its days', () => {
    expect(formatPeriod({ start: '2026-12-28', name: '' })).not.toContain('–');
    expect(
      formatPeriod({ start: '2026-12-28', end: '2026-12-31', name: 'Winter' }),
    ).toMatch(/–.*\(Winter\)$/);
  });

  it('toggles a weekday', async () => {
    const user = userEvent.setup();
    const field = input([5, 6]);
    renderWithProviders(<WeekdaysField input={field} />);
    await user.click(screen.getByLabelText('Friday'));
    expect(field.onChange).toHaveBeenCalledWith([4, 5, 6]);
    await user.click(screen.getByLabelText('Sunday'));
    expect(field.onChange).toHaveBeenLastCalledWith([5]);
  });

  it('adds and removes closures', async () => {
    const user = userEvent.setup();
    const field = input(ORGANIZATION.closures);
    renderWithProviders(<PeriodsField input={field} />);
    expect(screen.getAllByTestId('closure-row')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Add closure' }));
    expect(field.onChange).toHaveBeenLastCalledWith([
      ...ORGANIZATION.closures,
      { start: '', end: null, name: '' },
    ]);
    await user.click(screen.getByRole('button', { name: 'Remove closure' }));
    expect(field.onChange).toHaveBeenLastCalledWith([]);
  });

  it('adds and removes worked holidays', async () => {
    const user = userEvent.setup();
    const field = input(['2027-06-23']);
    renderWithProviders(<DatesField input={field} />);
    await user.click(screen.getByRole('button', { name: 'Add date' }));
    expect(field.onChange).toHaveBeenLastCalledWith(['2027-06-23', '']);
    await user.click(screen.getByRole('button', { name: 'Remove date' }));
    expect(field.onChange).toHaveBeenLastCalledWith([]);
  });
});
