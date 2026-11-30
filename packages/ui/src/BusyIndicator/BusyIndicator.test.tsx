import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BusyIndicator } from './BusyIndicator';

describe('BusyIndicator', () => {
  it('shows the spinner and label while active, and announces the label', async () => {
    render(<BusyIndicator active label="Recalculating…" data-testid="busy" />);
    expect(screen.getByTestId('busy')).toHaveAttribute('data-state', 'active');
    expect(screen.getByTestId('busy')).not.toHaveClass('invisible');
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    // Mounted already active: the region starts empty and then takes the
    // label, so the change is announced.
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Recalculating…'),
    );
  });

  it('takes no space while idle', () => {
    render(
      <BusyIndicator
        active={false}
        label="Recalculating…"
        data-testid="busy"
      />,
    );
    expect(screen.queryByTestId('busy')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('keeps its space, invisible, while idle with reserveSpace', () => {
    render(
      <BusyIndicator
        active={false}
        reserveSpace
        label="Recalculating…"
        data-testid="busy"
      />,
    );
    expect(screen.getByTestId('busy')).toHaveClass('invisible');
    expect(screen.getByTestId('busy')).toHaveTextContent('Recalculating…');
  });

  it('keeps one live region from idle to active', async () => {
    const { rerender } = render(
      <BusyIndicator active={false} label="Updating…" />,
    );
    const region = screen.getByRole('status');
    rerender(<BusyIndicator active label="Updating…" />);
    expect(screen.getByRole('status')).toBe(region);
    await waitFor(() => expect(region).toHaveTextContent('Updating…'));
  });

  it('hides the visible copy from screen readers', () => {
    render(<BusyIndicator active label="Updating…" data-testid="busy" />);
    expect(screen.getByTestId('busy')).toHaveAttribute('aria-hidden', 'true');
    // Only the live region is announced, not the visible label as well.
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });
});
