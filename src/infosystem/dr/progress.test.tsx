import { screen } from '@testing-library/react';
import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import { formatDayMonthTime, formatTime } from '@/core/dateUtils';
import { renderWithProviders } from '@/test/harness';

import { EtaCell } from './progress';

const running = (end: string) =>
  ({
    uuid: 'op-1',
    state: 'RUNNING',
    timing: { eta_seconds: 600, estimated_end: end },
  }) as any;

describe('EtaCell', () => {
  it('gives the time alone for an end later today', () => {
    // Noon today, whatever the hour the test runs at.
    const end = DateTime.now().set({ hour: 12, minute: 0 }).toISO();
    renderWithProviders(<EtaCell row={running(end)} />);
    expect(screen.getByTestId('dr-eta')).toHaveTextContent(
      `about 10m left, ends at ${formatTime(end)}`,
    );
  });

  it('gives the day too for an end on another day', () => {
    const end = DateTime.now().plus({ days: 2 }).toISO();
    renderWithProviders(<EtaCell row={running(end)} />);
    expect(screen.getByTestId('dr-eta')).toHaveTextContent(
      `ends at ${formatDayMonthTime(end)}`,
    );
  });

  it('says nothing once the operation has ended', () => {
    const end = DateTime.now().toISO();
    renderWithProviders(
      <EtaCell row={{ ...running(end), state: 'COMPLETED' }} />,
    );
    expect(screen.queryByTestId('dr-eta')).not.toBeInTheDocument();
  });
});
