import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FormField, FormLabel } from '../Form';

import { CopyFeedbackProvider } from './CopyButton';
import { CopyField } from './CopyField';

describe('CopyField', () => {
  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
  });

  it('shows the value read-only, named by its field label', () => {
    render(
      <FormField>
        <FormLabel>Invitation link</FormLabel>
        <CopyField value="https://example.org/invite/1" />
      </FormField>,
    );
    const input = screen.getByLabelText('Invitation link');
    expect(input).toHaveValue('https://example.org/invite/1');
    expect(input).toHaveAttribute('readonly');
    expect(input).not.toBeDisabled();
  });

  it('selects the whole value on focus', async () => {
    const user = userEvent.setup();
    render(<CopyField value="abc123" aria-label="Token" />);
    await user.click(screen.getByLabelText('Token'));
    const input = screen.getByLabelText('Token') as HTMLInputElement;
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 6]);
  });

  it('masks a secret until shown', () => {
    render(<CopyField value="abc123" aria-label="Token" secret />);
    expect(screen.getByLabelText('Token')).toHaveAttribute('type', 'password');
  });

  it('copies the value and reports it under its name', async () => {
    const user = userEvent.setup();
    const onCopied = vi.fn();
    render(
      <CopyFeedbackProvider onCopied={onCopied}>
        <CopyField
          value="https://example.org/feed"
          aria-label="Calendar link"
          copyLabel="Copy link"
          name="Calendar link"
        />
      </CopyFeedbackProvider>,
    );
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    await user.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(writeText).toHaveBeenCalledWith('https://example.org/feed');
    await waitFor(() =>
      expect(onCopied).toHaveBeenCalledWith({
        value: 'https://example.org/feed',
        name: 'Calendar link',
      }),
    );
  });
});
