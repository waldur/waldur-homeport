import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MissingOfferingUser } from 'waldur-js-client';

import { MissingOfferingUsersTable } from './MissingOfferingUsersTable';

const rows = [
  {
    kind: 'missing',
    user_uuid: 'u1',
    user_full_name: 'Alice Example',
    user_email: 'alice@example.com',
    projects: [{ uuid: 'p1', name: 'Research' }],
    last_failure: {
      reason: 'Backend refused the username',
      created: '2026-11-30T10:00:00Z',
    },
  },
  {
    kind: 'waiting_for_consent',
    user_uuid: 'u2',
    projects: [{ uuid: 'p1', name: 'Research' }],
    last_failure: null,
  },
] as unknown as MissingOfferingUser[];

// The table's fetcher pages the rows in memory; here the table holds them.
vi.mock('waldur-table/src/useTable', () => ({
  useTable: () => ({ fetch: vi.fn(), rows }),
}));

// Render every column for every row, which is what the test is about.
vi.mock('@/table/Table', () => ({
  default: ({ rows, columns }: any) => (
    <div>
      {rows.map((row) => (
        <div key={row.user_uuid}>
          {columns.map((column) => (
            <div key={column.id}>{column.render({ row })}</div>
          ))}
        </div>
      ))}
    </div>
  ),
}));

describe('MissingOfferingUsersTable', () => {
  it('shows members, their status and the last failure', () => {
    render(<MissingOfferingUsersTable offeringUuid="o1" rows={rows} />);
    expect(screen.getByText('Alice Example')).toBeInTheDocument();
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
    expect(
      screen.getByText('Backend refused the username'),
    ).toBeInTheDocument();
    expect(screen.getByText('Missing')).toBeInTheDocument();
  });

  it('hides a member who has not consented yet', () => {
    render(<MissingOfferingUsersTable offeringUuid="o1" rows={rows} />);
    expect(screen.getByText('Hidden')).toBeInTheDocument();
    expect(screen.getByText('Waiting for consent')).toBeInTheDocument();
    expect(screen.getByText('\u2014')).toBeInTheDocument();
  });
});
