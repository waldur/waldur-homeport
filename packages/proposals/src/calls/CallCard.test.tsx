import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { CallCard } from './CallCard';

const call = {
  uuid: 'call-uuid',
  name: 'Production Call',
  customer_name: 'Organisation',
  description: '',
  state: 'active',
  rounds: [],
  fixed_duration_in_days: null,
  image: null,
} as any;

describe('CallCard', () => {
  it('opens the call from the card, but not from its actions', async () => {
    const onOpen = vi.fn();
    const apply = vi.fn();
    renderWithProviders(
      <CallCard
        call={call}
        onOpen={onOpen}
        actions={
          <button type="button" onClick={apply}>
            Apply
          </button>
        }
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(apply).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
    await userEvent.click(screen.getByText('Production Call'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ status: 'open', cutoff_time: '2099-01-01T00:00:00Z' }, /Cutoff/],
    [{ status: 'open', cutoff_time: null }, /Continuously open/],
    [{ status: 'ended', cutoff_time: '2020-01-01T00:00:00Z' }, /Cutoff/],
  ])('says when the round closes (%j)', (round, text) => {
    renderWithProviders(
      <CallCard call={{ ...call, rounds: [round] }} onOpen={vi.fn()} />,
    );
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('reads an archived call as archived, whatever its rounds say', () => {
    renderWithProviders(
      <CallCard
        call={{
          ...call,
          state: 'archived',
          rounds: [{ status: 'open', cutoff_time: '2099-01-01T00:00:00Z' }],
        }}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByText('Archived')).toBeInTheDocument();
    expect(screen.queryByText(/Cutoff/)).not.toBeInTheDocument();
  });
});
