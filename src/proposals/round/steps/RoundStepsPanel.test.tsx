import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProtectedCallsRoundsApplySchedule,
  proposalProtectedCallsRoundsRetrieve,
  proposalProtectedCallsRoundsScheduleRetrieve,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';

import { RoundStepsPanel } from './RoundStepsPanel';

// The table itself is not under test: one row, every column drawn.
vi.mock('waldur-table/src/useTable', () => ({
  useTable: () => ({ fetch: vi.fn(), rows: [] }),
}));

vi.mock('@/table/Table', () => ({
  default: (props: any) => (
    <div>
      {props.columns.map((column: any, index: number) => (
        <div key={index}>{column.render({ row: STEP })}</div>
      ))}
    </div>
  ),
}));

// The check is due at the end of Mon 4 Jan 2027 in Luxembourg: 22:59:59
// UTC. One running deadline differs from the schedule after a closure.
const SCHEDULE = {
  calendar: {
    count_working_days: true,
    timezone: 'Europe/Luxembourg',
    weekend_days: [5, 6],
    holiday_country: 'LU',
    holiday_subdivision: '',
  },
  steps: [
    {
      step_uuid: 's1',
      key: 'check',
      name: 'Eligibility check',
      due_at: '2027-01-04T22:59:59Z',
      source: 'call',
      warnings: [],
      pending_changes: [],
    },
  ],
  pending_changes_count: 1,
};

const STEP = {
  round_step_uuid: 'rs1',
  has_discussion: false,
  step_uuid: 's1',
  step_key: 'check',
  step_name: 'Eligibility check',
  step_kind: 'decision',
  order: 0,
  round_scoped: false,
  has_reports: false,
  due_at: null,
  opened_at: null,
  proposals_at_step: 1,
};

const renderPanel = (refetch = vi.fn()) => {
  renderWithProviders(
    <RoundStepsPanel
      callUuid="c1"
      round={{ uuid: 'r1', name: 'Winter' } as any}
      canEdit
      refetch={refetch}
    />,
  );
  return refetch;
};

describe('RoundStepsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useModal().confirm).mockResolvedValue(undefined);
    vi.mocked(proposalProtectedCallsRoundsRetrieve).mockResolvedValue({
      data: { round_steps: [STEP] },
    } as any);
    vi.mocked(proposalProtectedCallsRoundsScheduleRetrieve).mockResolvedValue({
      data: SCHEDULE,
    } as any);
  });

  it('gives due dates in the working calendar’s time zone', async () => {
    renderPanel();
    expect(await screen.findByTestId('planned-due-check')).toHaveTextContent(
      '4 Jan 2027, 23:59',
    );
  });

  it('applies the schedule without reloading the rounds around it', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalProtectedCallsRoundsApplySchedule).mockResolvedValue({
      data: { moved: 1 },
    } as any);
    const parentRefetch = renderPanel();
    expect(
      await screen.findByText('A running deadline differs from the schedule'),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Apply the schedule' }),
    );
    await waitFor(() =>
      expect(proposalProtectedCallsRoundsApplySchedule).toHaveBeenCalled(),
    );
    expect(vi.mocked(useModal().confirm)).toHaveBeenCalled();
    // Reloading the rounds table would close this tab of the round's row.
    expect(parentRefetch).not.toHaveBeenCalled();
  });
});
