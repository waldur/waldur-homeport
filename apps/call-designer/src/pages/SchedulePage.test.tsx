import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callManagingOrganisationsDaysOffRetrieve,
  callManagingOrganisationsRetrieve,
  proposalProtectedCallsPartialUpdate,
  proposalProtectedCallsRetrieve,
  proposalProtectedCallsWorkflowDescriptionRetrieve,
  proposalProtectedCallsWorkflowStepsList,
  proposalProtectedCallsWorkflowStepsPartialUpdate,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { useModal } from 'waldur-ui';

import { EditableCall } from '../queries';
import { CALL_STEPS, describeCall, SPRING, WINTER } from '../schedule.fixture';

import { SchedulePage } from './SchedulePage';

const CALL = {
  uuid: 'autumn',
  name: 'Autumn call',
  manager_uuid: 'organizer-1',
  customer_uuid: 'customer-1',
  state: 'active',
} as EditableCall;

const renderPage = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <Provider store={createTablesStore()}>
        <SchedulePage call={CALL} />
      </Provider>
    </QueryClientProvider>,
  );

const durationsCard = () => screen.findByTestId('step-durations');

describe('Schedule page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
      data: {
        ...CALL,
        target_decision_days: 30,
        extra_non_working_days: [
          { start: '2027-01-11', end: '2027-01-12', name: 'Panel break' },
        ],
      },
    } as any);
    vi.mocked(
      proposalProtectedCallsWorkflowDescriptionRetrieve,
    ).mockResolvedValue({ data: describeCall() } as any);
    vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
      data: CALL_STEPS,
    } as any);
    vi.mocked(callManagingOrganisationsRetrieve).mockResolvedValue({
      data: {
        uuid: 'organizer-1',
        count_working_days: true,
        calendar_timezone: 'Europe/Tallinn',
        weekend_days: [5, 6],
        holiday_country: 'EE',
        holiday_subdivision: '',
        closures: [],
      },
    } as any);
    vi.mocked(callManagingOrganisationsDaysOffRetrieve).mockResolvedValue({
      data: {
        count_working_days: true,
        timezone: 'Europe/Tallinn',
        start: '2026-12-23',
        end: '2027-12-23',
        days_off: [
          {
            date: '2027-02-24',
            kind: 'public_holiday',
            name: 'Independence Day',
          },
        ],
      },
    } as any);
    vi.mocked(
      proposalProtectedCallsWorkflowStepsPartialUpdate,
    ).mockResolvedValue({ data: {} } as any);
    vi.mocked(proposalProtectedCallsPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
  });

  it('saves a changed duration for every round, then reads the plans again', async () => {
    const user = userEvent.setup();
    renderPage();
    const card = await durationsCard();
    const input = within(card).getByLabelText(
      'Duration of Administrative check',
    );
    await user.clear(input);
    await user.type(input, '8');
    await user.click(
      within(card).getByRole('button', { name: 'Save durations' }),
    );

    await waitFor(() =>
      expect(
        proposalProtectedCallsWorkflowStepsPartialUpdate,
      ).toHaveBeenCalledWith({
        path: { uuid: 'autumn', obj_uuid: 'uuid-check' },
        body: { duration_in_days: 8 },
      }),
    );
    // Only the step changed, and not the call's target.
    expect(
      proposalProtectedCallsWorkflowStepsPartialUpdate,
    ).toHaveBeenCalledTimes(1);
    expect(proposalProtectedCallsPartialUpdate).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        proposalProtectedCallsWorkflowDescriptionRetrieve,
      ).toHaveBeenCalledTimes(2),
    );
  });

  it('marks a step a round sets itself, linking to that round', async () => {
    renderPage();
    const row = await screen.findByTestId('duration-row-technical');
    const link = within(row).getByRole('link', {
      name: /Winter: own duration/,
    });
    expect(link.getAttribute('href')).toContain(
      '/call/autumn/edit/?tab=rounds&round=winter&round_tab=steps',
    );
    expect(
      within(screen.getByTestId('duration-row-check')).queryByTestId(
        'round-overrides',
      ),
    ).toBeNull();
    // The steps after the award are planned on their own.
    expect(screen.queryByTestId('duration-row-final')).toBeNull();
  });

  it('saves the decision target from its edit dialog', async () => {
    renderPage();
    await userEvent.click(
      await screen.findByTestId('edit-target_decision_days'),
    );
    const [, dialog] = vi.mocked(useModal().openDialog).mock.lastCall as any;
    const { validate } = dialog.resolve.fieldProps;
    for (const refused of ['0', '2.5', '3651']) {
      expect(validate(refused)).toMatch(/from 1 to 3650/);
    }
    expect(validate(null)).toBeUndefined();
    await act(() => dialog.resolve.callback({ target_decision_days: 45 }));
    expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
      path: { uuid: 'autumn' },
      body: { target_decision_days: 45 },
    });
    expect(
      proposalProtectedCallsWorkflowStepsPartialUpdate,
    ).not.toHaveBeenCalled();
  });

  it('keeps typed durations while the round plans are looked at', async () => {
    const user = userEvent.setup();
    renderPage();
    const card = await durationsCard();
    const input = within(card).getByLabelText(
      'Duration of Administrative check',
    );
    await user.clear(input);
    await user.type(input, '8');
    await user.click(screen.getByRole('tab', { name: "Each round's plan" }));
    await user.click(screen.getByRole('tab', { name: 'For every round' }));
    expect(
      (
        within(await durationsCard()).getByLabelText(
          'Duration of Administrative check',
        ) as HTMLInputElement
      ).value,
    ).toBe('8');
  });

  it("shows the round's decision, lateness and pending deadline changes", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('tab', { name: "Each round's plan" }),
    );
    const plans = await screen.findByTestId('round-plans');
    expect(within(plans).getByText(/the round's allocation date/)).toBeTruthy();
    expect(within(plans).getByTestId('decision-lateness').textContent).toMatch(
      /2 working days late/,
    );
    const pending = within(plans).getByTestId('pending-changes');
    expect(pending.textContent).toMatch(/^3 running deadlines/);
    expect(
      within(pending)
        .getByRole('link', { name: /Apply the schedule/ })
        .getAttribute('href'),
    ).toContain('round=winter&round_tab=steps');
    // Each step's due date stands by its bar, and what needs a look below.
    expect(within(plans).getAllByTestId('gantt-due')).toHaveLength(4);
    expect(within(plans).getByTestId('round-warnings').textContent).toMatch(
      /Allocation decision/,
    );
  });

  it('tells more about a step chosen on the timeline', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('tab', { name: "Each round's plan" }),
    );
    const row = await screen.findByTestId('timeline-row-decision');
    expect(row.getAttribute('data-late')).toBe('true');
    expect(screen.queryByTestId('timeline-step-detail')).toBeNull();
    await user.click(row);
    expect(row.getAttribute('aria-pressed')).toBe('true');
    const detail = screen.getByTestId('timeline-step-detail');
    expect(detail.textContent).toMatch(/Allocation decision/);
    expect(detail.textContent).toMatch(/Due after the round's decision date/);
    expect(
      within(detail)
        .getByRole('link', { name: /Change in this round/ })
        .getAttribute('href'),
    ).toContain('round=winter&round_tab=steps');
    await user.click(within(detail).getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('timeline-step-detail')).toBeNull();
  });

  it('points out the steps a warning names', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('tab', { name: "Each round's plan" }),
    );
    const [warning] = within(
      await screen.findByTestId('round-warnings'),
    ).getAllByRole('button');
    await user.hover(warning);
    const row = screen.getByTestId('timeline-row-decision');
    expect(row.getAttribute('data-pointed')).toBe('true');
    expect(
      screen.getByTestId('timeline-row-check').getAttribute('data-pointed'),
    ).toBe('false');
    await user.unhover(warning);
    expect(row.getAttribute('data-pointed')).toBe('false');

    // From the keyboard too; choosing it shows the step.
    act(() => warning.focus());
    expect(row.getAttribute('data-pointed')).toBe('true');
    await user.keyboard('{Enter}');
    expect(row.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('timeline-step-detail').textContent).toMatch(
      /Allocation decision/,
    );
  });

  it("saves the call's days off in order, without blank rows", async () => {
    renderPage();
    const card = await screen.findByTestId('decision-and-days-off');
    expect(card.textContent).toMatch(
      /11 Jan 2027 – 12 Jan 2027 \(Panel break\)/,
    );
    await userEvent.click(
      within(card).getByTestId('edit-extra_non_working_days'),
    );
    const [, dialog] = vi.mocked(useModal().openDialog).mock.lastCall as any;
    expect(dialog.resolve.fieldProps.labels.add).toBe('Add days off');
    await act(() =>
      dialog.resolve.callback({
        extra_non_working_days: [
          { start: '2027-01-11', end: '2027-01-12', name: 'Panel break' },
          { start: '', end: null, name: '' },
          { start: '2027-01-04', end: '', name: ' Retreat ' },
        ],
      }),
    );
    expect(proposalProtectedCallsPartialUpdate).toHaveBeenCalledWith({
      path: { uuid: 'autumn' },
      body: {
        extra_non_working_days: [
          { start: '2027-01-04', end: null, name: 'Retreat' },
          { start: '2027-01-11', end: '2027-01-12', name: 'Panel break' },
        ],
      },
    });
  });

  it('marks the steps that run in parallel as the Steps page does', async () => {
    renderPage();
    await durationsCard();
    expect(screen.getAllByText('Runs in parallel')).toHaveLength(1);
    expect(screen.getByTestId('duration-row-technical').className).toContain(
      'step-row--parallel',
    );
    expect(screen.getByTestId('duration-row-check').className).not.toContain(
      'step-row--parallel',
    );
  });

  it('shows durations and the calendar for a call without rounds', async () => {
    vi.mocked(
      proposalProtectedCallsWorkflowDescriptionRetrieve,
    ).mockResolvedValue({ data: describeCall([]) } as any);
    renderPage();
    expect(await screen.findByTestId('no-rounds')).toBeTruthy();
    expect(screen.getByTestId('step-durations')).toBeTruthy();
    const calendar = screen.getByTestId('organisation-calendar').textContent;
    expect(calendar).toMatch(/public holidays of Estonia/);
    expect(calendar).toMatch(/Independence Day/);
  });

  it('keeps what saved when saving the durations fails partway', async () => {
    vi.mocked(proposalProtectedCallsWorkflowStepsPartialUpdate)
      .mockResolvedValueOnce({ data: {} } as any)
      .mockRejectedValueOnce(new Error('Server error'));
    const user = userEvent.setup();
    renderPage();
    const card = await durationsCard();
    const check = within(card).getByLabelText(
      'Duration of Administrative check',
    ) as HTMLInputElement;
    const technical = within(card).getByLabelText(
      'Duration of Technical assessment',
    ) as HTMLInputElement;
    await user.clear(check);
    await user.type(check, '8');
    await user.clear(technical);
    await user.type(technical, '12');
    await user.click(
      within(card).getByRole('button', { name: 'Save durations' }),
    );

    // The first step saved: the plans are read again, and its draft is
    // gone. The second keeps its draft, to try again.
    await waitFor(() =>
      expect(
        proposalProtectedCallsWorkflowDescriptionRetrieve,
      ).toHaveBeenCalledTimes(2),
    );
    await waitFor(() => expect(check.value).toBe('5'));
    expect(technical.value).toBe('12');
  });

  it("says why no duration can be changed when the steps can't be read", async () => {
    vi.mocked(proposalProtectedCallsWorkflowStepsList).mockRejectedValue(
      new Error('Server error'),
    );
    renderPage();
    const card = await durationsCard();
    expect(
      await within(card).findByText(/steps could not be loaded/),
    ).toBeTruthy();
    const input = within(card).getByLabelText(
      'Duration of Administrative check',
    ) as HTMLInputElement;
    expect(input.disabled).toBe(true);
    expect(input.title).toBe("The call's steps could not be loaded.");
  });

  it("dates the decision by the round's own decision date", async () => {
    // 12.5 hours after the cut-off's time of day: a day count would round
    // onto the next day.
    vi.mocked(
      proposalProtectedCallsWorkflowDescriptionRetrieve,
    ).mockResolvedValue({
      data: describeCall([
        { ...WINTER, decision_date: '2027-01-22T21:30:00Z' } as any,
      ]),
    } as any);
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('tab', { name: "Each round's plan" }),
    );
    expect((await screen.findByTestId('timeline-decision')).textContent).toBe(
      'Decision 22 Jan 2027',
    );
  });

  it("dates each step on the working calendar's clock, not the browser's", async () => {
    // The tests run in Europe/Tallinn; the round's calendar is UTC, where
    // the decision step is due at the end of 26 Jan, 00:59 on 27 Jan here.
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('tab', { name: "Each round's plan" }),
    );
    const row = await screen.findByTestId('timeline-row-decision');
    expect(within(row).getByTestId('gantt-due').textContent).toBe(
      '26 Jan 2027',
    );
    expect(screen.getByTestId('decision-lateness').textContent).toMatch(
      /due 26 Jan 2027/,
    );
  });

  it('calls a decision step late when due later on the decision day', async () => {
    vi.mocked(
      proposalProtectedCallsWorkflowDescriptionRetrieve,
    ).mockResolvedValue({
      data: describeCall([
        { ...WINTER, decision_date: '2027-01-26T12:00:00Z' } as any,
      ]),
    } as any);
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('tab', { name: "Each round's plan" }),
    );
    expect(
      (await screen.findByTestId('decision-lateness')).textContent,
    ).toMatch(/later that day than the decision/);
  });

  it('keeps the round being looked at when the plans are read again', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('tab', { name: "Each round's plan" }),
    );
    // Winter decides next, so it opens on its own.
    const opened = (await screen.findByTestId('round-plans')).textContent;
    expect(opened).toMatch(/Winter/);
    expect(opened).not.toMatch(/Spring/);
    await user.click(await screen.findByTestId('timeline-row-decision'));
    // Read again, Spring now decides first: Winter, and its chosen step, stay.
    vi.mocked(
      proposalProtectedCallsWorkflowDescriptionRetrieve,
    ).mockResolvedValue({
      data: describeCall([
        { ...WINTER, decision_date: '2020-01-01T00:00:00Z' } as any,
        { ...SPRING, decision_date: '2027-01-10T00:00:00Z' } as any,
      ]),
    } as any);
    await user.click(screen.getByRole('tab', { name: 'For every round' }));
    const card = await durationsCard();
    const input = within(card).getByLabelText(
      'Duration of Administrative check',
    );
    await user.clear(input);
    await user.type(input, '8');
    await user.click(
      within(card).getByRole('button', { name: 'Save durations' }),
    );
    await waitFor(() =>
      expect(
        proposalProtectedCallsWorkflowDescriptionRetrieve,
      ).toHaveBeenCalledTimes(2),
    );
    await user.click(screen.getByRole('tab', { name: "Each round's plan" }));
    const plans = screen.getByTestId('round-plans').textContent;
    expect(plans).toMatch(/Winter/);
    expect(plans).not.toMatch(/Spring/);
    expect(screen.getByTestId('timeline-step-detail').textContent).toMatch(
      /Allocation decision/,
    );
  });

  it("says a call's days off move nothing while its organization counts calendar days", async () => {
    vi.mocked(callManagingOrganisationsRetrieve).mockResolvedValue({
      data: { uuid: 'organizer-1', count_working_days: false, closures: [] },
    } as any);
    renderPage();
    expect(
      await within(
        await screen.findByTestId('decision-and-days-off'),
      ).findByText(/so these days do not move deadlines/),
    ).toBeTruthy();
  });
});
