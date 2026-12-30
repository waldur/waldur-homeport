import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { lazyComponent } from './lazyComponent';

const Page = ({ label }: { label: string }) => <p>{label}</p>;

it("shows a micro-app's own error for a chunk that failed, and retries on the next mount", async () => {
  const loader = vi
    .fn()
    .mockRejectedValueOnce(new Error('chunk gone'))
    .mockResolvedValue({ default: Page });
  const LazyPage = lazyComponent(loader);

  const first = render(<LazyPage label="Recovery" />);
  expect(await screen.findByText('Something went wrong')).toBeInTheDocument();
  expect(screen.getByText('chunk gone')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  first.unmount();

  render(<LazyPage label="Recovery" />);
  expect(await screen.findByText('Recovery')).toBeInTheDocument();
  expect(loader).toHaveBeenCalledTimes(2);
});
