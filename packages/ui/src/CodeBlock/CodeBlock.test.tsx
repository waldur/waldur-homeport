import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PreBlock } from './PreBlock';

const stubClipboard = () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
  return writeText;
};

// Text exactly as rendered: no whitespace collapsing.
const exact = { normalizer: (text: string) => text };

afterEach(() => {
  Object.defineProperty(navigator, 'clipboard', {
    value: undefined,
    configurable: true,
  });
});

describe('PreBlock', () => {
  it('keeps lines as written', () => {
    render(<PreBlock lines={['a = 1', '  b = a × 2']} />);
    expect(screen.getByText('a = 1\n  b = a × 2', exact)).toBeInTheDocument();
  });

  it('wraps by default; unwrapped, it scrolls and takes focus', () => {
    const { rerender } = render(<PreBlock data-testid="block">text</PreBlock>);
    expect(screen.getByText('text')).toHaveClass('whitespace-pre-wrap');
    expect(screen.getByTestId('block')).not.toHaveAttribute('tabindex');

    rerender(
      <PreBlock data-testid="block" wrap={false} label="Log">
        text
      </PreBlock>,
    );
    expect(screen.getByText('text')).toHaveClass('whitespace-pre');
    expect(screen.getByTestId('block')).toHaveAttribute('tabindex', '0');
    // Focusable, so named: a screen reader says what the focus is on.
    expect(screen.getByRole('region', { name: 'Log' })).toBe(
      screen.getByTestId('block'),
    );
  });

  it('has no copy button without labels', () => {
    render(<PreBlock>text</PreBlock>);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('copies its text', async () => {
    const writeText = stubClipboard();
    render(
      <PreBlock lines={['one', 'two']} copyLabel="Copy" copiedLabel="Copied" />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('one\ntwo'));
  });
});
