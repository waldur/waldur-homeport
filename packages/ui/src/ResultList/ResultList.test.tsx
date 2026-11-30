import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ResultList, ResultListItem } from './ResultList';

const LABELS = { done: 'Saved', skipped: 'Skipped', failed: 'Failed' };

const ITEMS: ResultListItem[] = [
  { key: 'web', label: 'Component: web', status: 'done' },
  {
    key: 'db',
    label: 'Component: db',
    status: 'skipped',
    detail: 'One of its components is missing.',
  },
  {
    key: 'link',
    label: 'Dependency: web → db',
    status: 'failed',
    detail: 'Could not be saved.',
  },
];

describe('ResultList', () => {
  it('lists every item with its outcome in words', () => {
    render(<ResultList items={ITEMS} statusLabels={LABELS} />);
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Saved: Component: web');
    expect(rows[1]).toHaveTextContent('Skipped: Component: db');
    expect(rows[2]).toHaveAttribute('data-status', 'failed');
  });

  it('draws a failure detail in the danger colour', () => {
    render(<ResultList items={ITEMS} statusLabels={LABELS} />);
    expect(screen.getByText('Could not be saved.')).toHaveClass('text-danger');
    expect(screen.getByText('One of its components is missing.')).toHaveClass(
      'text-tertiary',
    );
  });

  it('hides the icons from screen readers', () => {
    render(<ResultList items={ITEMS.slice(0, 1)} statusLabels={LABELS} />);
    const row = screen.getByRole('listitem');
    expect(within(row).getByTestId('CheckCircleIcon')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(within(row).getByText('Saved:')).toHaveClass('sr-only');
  });
});
