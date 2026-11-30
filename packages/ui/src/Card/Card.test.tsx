import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Card } from './Card';

describe('Card', () => {
  it('is unselected by default', () => {
    render(<Card data-testid="card">Body</Card>);

    const card = screen.getByTestId('card');
    expect(card).not.toHaveAttribute('data-selected');
    expect(card).not.toHaveClass('border-brand');
  });

  it('draws a selected card with a brand border and ring', () => {
    render(
      <Card data-testid="card" selected>
        Body
      </Card>,
    );

    const card = screen.getByTestId('card');
    expect(card).toHaveAttribute('data-selected', '');
    expect(card).toHaveClass('border-brand', 'ring-2');
    // Visual only: a plain card takes no aria-selected.
    expect(card).not.toHaveAttribute('aria-selected');
  });

  it('selects the child it is drawn on with asChild', () => {
    render(
      <ul>
        <Card asChild bordered selected>
          <li>Connection</li>
        </Card>
      </ul>,
    );

    const item = screen.getByRole('listitem');
    expect(item).toHaveAttribute('data-slot', 'card');
    expect(item).toHaveAttribute('data-selected', '');
    expect(item).toHaveClass('border-brand');
  });
});
