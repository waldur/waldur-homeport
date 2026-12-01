import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { TosDataTables } from './TosDataTables';

const months = ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08'].map(
  (date, index) => ({ date, count: index + 1 }),
);

const data = {
  tos_version_adoption: [],
  active_users_count: 10,
  accepted_consents_count: 6,
  revoked_consents_count: 1,
  accepted_consents_over_time: months,
  revoked_consents_over_time: months,
} as any;

describe('TosDataTables', () => {
  it('shows the recent months until all are asked for', async () => {
    renderWithProviders(
      <TosDataTables data={data} selectedTable="acceptedTrend" />,
    );

    expect(screen.queryByText('2026-04')).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('Show all months'));
    expect(screen.getByText('2026-04')).toBeInTheDocument();
  });

  it('keeps each trend table collapsed on its own', async () => {
    const { rerender } = renderWithProviders(
      <TosDataTables data={data} selectedTable="acceptedTrend" />,
    );
    await userEvent.click(screen.getByText('Show all months'));

    rerender(<TosDataTables data={data} selectedTable="revokedTrend" />);

    expect(screen.queryByText('2026-04')).not.toBeInTheDocument();
    expect(screen.getByText('Show all months')).toBeInTheDocument();
  });

  it('says when there is no data', () => {
    renderWithProviders(
      <TosDataTables data={data} selectedTable="versionAdoption" />,
    );

    expect(screen.getByText('No data available')).toBeInTheDocument();
  });
});
