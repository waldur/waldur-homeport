import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { QueryState } from './QueryState';

const query = (state: Partial<{ isLoading: boolean; isError: boolean }>) => ({
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
  ...state,
});

describe('QueryState', () => {
  it('shows a spinner while loading, and not the content', () => {
    const content = vi.fn(() => 'Content');
    render(
      <QueryState query={query({ isLoading: true })} errorTitle="Failed">
        {content}
      </QueryState>,
    );
    expect(screen.queryByText('Content')).not.toBeInTheDocument();
    expect(screen.queryByText('Failed')).not.toBeInTheDocument();
    expect(content).not.toHaveBeenCalled();
  });

  it('says what failed and retries', async () => {
    const failed = query({ isError: true });
    render(
      <QueryState query={failed} errorTitle="Could not load your projects">
        Content
      </QueryState>,
    );
    expect(
      screen.getByText('Could not load your projects'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Content')).not.toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Reload' }));
    expect(failed.refetch).toHaveBeenCalledTimes(1);
  });

  it('shows the empty state when there is nothing', () => {
    render(
      <QueryState
        query={query({})}
        errorTitle="Failed"
        isEmpty
        empty={<p>No projects</p>}
      >
        Content
      </QueryState>,
    );
    expect(screen.getByText('No projects')).toBeInTheDocument();
    expect(screen.queryByText('Content')).not.toBeInTheDocument();
  });

  it('shows the content once there is data', () => {
    render(
      <QueryState query={query({})} errorTitle="Failed">
        {() => <p>Content</p>}
      </QueryState>,
    );
    expect(screen.getByText('Content')).toBeInTheDocument();
  });
});
