import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import { CollectorIntro } from './CollectorIntro';

afterEach(() => vi.restoreAllMocks());

const renderWithHeight = (height: number) => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(
    height,
  );
  render(<CollectorIntro text="We are testing the order pages." />);
};

it('shows a short intro whole', () => {
  renderWithHeight(20);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('opens a long intro', async () => {
  renderWithHeight(300);
  await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
  expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
});
