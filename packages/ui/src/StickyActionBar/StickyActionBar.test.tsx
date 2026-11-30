import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StickyActionBar } from './StickyActionBar';

describe('StickyActionBar', () => {
  it('lays out its slots in order', () => {
    render(
      <StickyActionBar
        data-testid="bar"
        start={<button type="button">Back</button>}
        status="Step 2 of 4"
        actions={<button type="button">Continue</button>}
      />,
    );
    const bar = screen.getByTestId('bar');
    expect(bar).toHaveTextContent('BackStep 2 of 4Continue');
    expect(bar).toHaveClass('sticky', 'bottom-0', 'border-t', 'bg-card');
  });

  it('leaves out empty slots', () => {
    render(
      <StickyActionBar
        data-testid="bar"
        actions={<button type="button">Save</button>}
      />,
    );
    expect(screen.getByTestId('bar')).toHaveTextContent(/^Save$/);
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });
});
