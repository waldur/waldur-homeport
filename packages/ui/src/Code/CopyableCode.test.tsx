import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CopyFeedbackProvider } from '../CopyButton';

import { CopyableCode } from './CopyableCode';

const SHA = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';

const stubClipboard = (writeText: (value: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });

describe('CopyableCode', () => {
  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
  });

  it('shows the value as code, cut in the middle, whole on hover', () => {
    render(
      <CopyableCode
        value={SHA}
        copyLabel="Copy SHA-256"
        copiedLabel="Copied"
        tailLength={6}
      />,
    );

    // The code element and the truncation inside it both carry the title.
    const [code] = screen.getAllByTitle(SHA);
    expect(code).toHaveAttribute('data-slot', 'code');
    expect(screen.getByTestId('middle-truncate-tail')).toHaveTextContent(
      SHA.slice(-6),
    );
    // Read out once, whole.
    expect(code).toHaveTextContent(SHA);
  });

  it('copies the whole value from an icon button', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    const onCopied = vi.fn();
    render(
      <CopyFeedbackProvider onCopied={onCopied}>
        <CopyableCode
          value={SHA}
          name="SHA-256"
          copyLabel="Copy SHA-256"
          copiedLabel="Copied"
        />
      </CopyFeedbackProvider>,
    );
    stubClipboard(writeText);

    await user.click(screen.getByRole('button', { name: 'Copy SHA-256' }));

    expect(writeText).toHaveBeenCalledWith(SHA);
    await waitFor(() =>
      expect(onCopied).toHaveBeenCalledWith({ value: SHA, name: 'SHA-256' }),
    );
  });

  it.each([null, undefined, ''])(
    'renders `empty` and no button for %p',
    (value) => {
      render(
        <CopyableCode
          value={value}
          copyLabel="Copy"
          copiedLabel="Copied"
          empty={<span>Not computed</span>}
        />,
      );

      expect(screen.getByText('Not computed')).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.queryByTitle(/./)).not.toBeInTheDocument();
    },
  );

  it('renders nothing for an empty value without `empty`', () => {
    const { container } = render(
      <CopyableCode value="" copyLabel="Copy" copiedLabel="Copied" />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
