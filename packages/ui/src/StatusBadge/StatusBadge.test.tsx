import '@testing-library/jest-dom';
import { CheckIcon } from '@phosphor-icons/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createStatusBadge, StatusBadge, StatusBadgeMap } from './StatusBadge';

const MAP: StatusBadgeMap = {
  active: {
    variant: 'success',
    label: 'Active',
    icon: <CheckIcon weight="bold" />,
  },
  retired: { variant: 'warning', label: 'Retired' },
};

describe('StatusBadge', () => {
  it('draws a known status with its variant, label and icon', () => {
    render(<StatusBadge status="active" map={MAP} />);
    const badge = screen.getByText('Active');
    expect(badge).toHaveAttribute('data-variant', 'success');
    expect(badge).toHaveAttribute('data-status', 'active');
    expect(screen.getByTestId('badge-left-icon')).toBeInTheDocument();
  });

  it('draws an unknown status as it is, neutral', () => {
    render(<StatusBadge status="migrating" map={MAP} />);
    expect(screen.getByText('migrating')).toHaveAttribute(
      'data-variant',
      'neutral',
    );
  });

  it('takes another fallback variant', () => {
    render(<StatusBadge status="migrating" map={MAP} fallback="info" />);
    expect(screen.getByText('migrating')).toHaveAttribute(
      'data-variant',
      'info',
    );
  });

  it('does not take inherited keys as statuses', () => {
    render(<StatusBadge status="toString" map={MAP} />);
    expect(screen.getByText('toString')).toHaveAttribute(
      'data-variant',
      'neutral',
    );
  });

  it('draws nothing for no status', () => {
    const { container } = render(<StatusBadge status={null} map={MAP} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('reads a map function at render', () => {
    const map = vi.fn(() => MAP);
    render(<StatusBadge status="retired" map={map} />);
    expect(map).toHaveBeenCalled();
    expect(screen.getByText('Retired')).toHaveAttribute(
      'data-variant',
      'warning',
    );
  });
});

describe('createStatusBadge', () => {
  it('binds a map and passes badge props through', () => {
    const StateBadge = createStatusBadge(() => MAP, { fallback: 'danger' });
    render(
      <>
        <StateBadge status="active" size="sm" data-testid="known" />
        <StateBadge status="lost" />
      </>,
    );
    expect(screen.getByTestId('known')).toHaveTextContent('Active');
    expect(screen.getByText('lost')).toHaveAttribute('data-variant', 'danger');
  });
});
