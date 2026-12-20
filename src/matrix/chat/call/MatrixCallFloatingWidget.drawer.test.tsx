import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { DrawerProvider, drawerServiceRef } from '@/drawer/DrawerContext';
import { DrawerRoot } from '@/drawer/DrawerRoot';
import { DRAWER_SHELL_CLASS } from '@/drawer/shellClasses';

import { MatrixCallFloatingWidget } from './MatrixCallFloatingWidget';

vi.mock('./useMatrixCall', () => ({
  useMatrixCall: () => ({ callRoomUuid: 'room-1', encrypted: true }),
}));

it('takes a click while the chat drawer is open, and leaves that open', async () => {
  const onClick = vi.fn();
  render(
    <DrawerProvider>
      <DrawerRoot />
      <MatrixCallFloatingWidget roomName="Project" />
    </DrawerProvider>,
  );
  act(() =>
    drawerServiceRef!.openDrawer(() => <div>Rooms</div>, {
      shellClass: DRAWER_SHELL_CLASS.support,
    }),
  );
  await screen.findByText('Rooms');
  expect(screen.getByLabelText('End-to-end encrypted')).toBeInTheDocument();
  // As the microphone's icon, replaced by the other one on a click.
  const icon = document.createElement('i');
  icon.addEventListener('click', () => {
    icon.remove();
    onClick();
  });
  screen.getByTestId('call-widget-portal-target').append(icon);

  await userEvent.click(icon);
  expect(onClick).toHaveBeenCalledOnce();
  expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open');
});
