import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FloatingSubmitButton } from './FloatingSubmitButton';

vi.mock('@/core/useOnScreen', () => ({ default: () => true }));

describe('FloatingSubmitButton', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('anchors the tooltip with the reasons to the disabled button', async () => {
    const consoleError = vi.spyOn(console, 'error');
    render(
      <FloatingSubmitButton
        submitting={false}
        errors={{ draft: 'Save your draft to check it again.' }}
      />,
    );
    // The button in place and its floating copy below xl.
    const [button] = screen.getAllByRole('button', { name: 'Submit' });
    expect(button).toBeDisabled();

    await userEvent.hover(button);

    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Save your draft to check it again.',
    );
    // Without the ref the tooltip still opens, but has nothing to position
    // against: React warns, and the bubble lands far off screen.
    const refWarnings = consoleError.mock.calls.filter((args) =>
      String(args[0]).includes('Function components cannot be given refs'),
    );
    expect(refWarnings).toEqual([]);
  });
});
