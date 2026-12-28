import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, Mock, vi } from 'vitest';

import { useModal } from '@/modal/actions';

import { RoleHistoryButton } from './RoleHistoryButton';

it('opens the events of that role only', async () => {
  const openDialog = vi.fn();
  (useModal as Mock).mockReturnValue({ openDialog, closeDialog: vi.fn() });
  render(<RoleHistoryButton row={{ uuid: 'abc' } as any} />);

  await userEvent.click(screen.getByText('History log'));

  expect(openDialog).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ filter: { role_uuid: 'abc' } }),
  );
});
