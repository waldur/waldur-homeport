import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import MatrixCallView from './MatrixCallView';

// One object, as the context is: the view's effects depend on its arrays.
const call = vi.hoisted(() => ({
  callState: 'error',
  error: 'Could not connect to the call.',
  credentials: null,
  callMembers: [],
  callRoomId: '!call:s',
  callRoomUuid: 'call-uuid',
  startCall: vi.fn(),
}));

vi.mock('../useMatrixClient', () => ({
  useMatrixClient: () => ({
    client: null,
    userId: '@me:s',
    activeRoomId: '!open:s',
    activeRoomUuid: 'open-uuid',
  }),
}));
vi.mock('./useMatrixCall', () => ({ useMatrixCall: () => call }));

// A call joined from a toast is not in the room that is open.
it("retries the failed call's room, not the open one", async () => {
  render(<MatrixCallView />);
  await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
  expect(call.startCall).toHaveBeenCalledExactlyOnceWith({
    roomId: '!call:s',
    roomUuid: 'call-uuid',
  });
});
