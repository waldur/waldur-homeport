import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthenticationEvents } from './AuthenticationEvents';

const useTable = vi.hoisted(() => vi.fn());

vi.mock('waldur-table/src/useTable', () => ({ useTable }));
vi.mock('@/table/Table', () => ({
  default: ({ title, columns, hasQuery, expandableRow }) => (
    <div>
      <h1>{title}</h1>
      {hasQuery && <span>search</span>}
      {expandableRow && <span>expandable</span>}
      <ul>
        {columns.map((column) => (
          <li
            key={column.title}
            data-ellipsis={String(column.ellipsis ?? true)}
          >
            {column.title}
          </li>
        ))}
      </ul>
    </div>
  ),
}));

const user = {
  uuid: 'user-uuid',
  url: 'https://example.com/api/users/user-uuid/',
};

describe('AuthenticationEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useTable.mockReturnValue({});
  });

  it('asks for the authentication events of the user only', () => {
    render(<AuthenticationEvents user={user} />);
    expect(useTable.mock.calls[0][0].filter).toEqual({
      scope: user.url,
      feature: 'auth',
    });
  });

  it('is the audit log table under its own title', () => {
    render(<AuthenticationEvents user={user} />);
    expect(
      screen.getByRole('heading', { name: 'Authentication events' }),
    ).toBeInTheDocument();
    expect(screen.getByText('search')).toBeInTheDocument();
    expect(screen.getByText('expandable')).toBeInTheDocument();
  });

  it('does not cut the message', () => {
    render(<AuthenticationEvents user={user} />);
    expect(screen.getByText('Message')).toHaveAttribute(
      'data-ellipsis',
      'false',
    );
  });
});
