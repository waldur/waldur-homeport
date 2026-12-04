import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ProvidersFailedAlert } from './components';

describe('ProvidersFailedAlert', () => {
  it('says the providers failed to load and retries', async () => {
    const onRetry = vi.fn();
    render(<ProvidersFailedAlert onRetry={onRetry} />);
    expect(
      screen.getByText('Could not load your service providers'),
    ).toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
