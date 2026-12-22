import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Project } from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { BatchSetEndDateAction } from './BatchSetEndDateAction';

vi.mock('@/resource/actions/ActionItem', () => ({
  ActionItem: ({ title, action }) => <button onClick={action}>{title}</button>,
}));

const active = { uuid: 'active', customer_uuid: 'c' } as Project;
const removed = { ...active, uuid: 'removed', is_removed: true } as Project;

describe('BatchSetEndDateAction', () => {
  const openDialog = vi.fn();

  beforeEach(() => {
    openDialog.mockReset();
    vi.mocked(useModal).mockReturnValue({ openDialog } as any);
    vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
  });

  it('leaves removed projects out of the dialog', async () => {
    renderWithProviders(
      <BatchSetEndDateAction rows={[active, removed]} refetch={vi.fn()} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Set end date' }));
    expect(openDialog.mock.calls[0][1].resolve.rows).toEqual([active]);
  });

  it('is hidden when only removed projects are selected', () => {
    renderWithProviders(
      <BatchSetEndDateAction rows={[removed]} refetch={vi.fn()} />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
