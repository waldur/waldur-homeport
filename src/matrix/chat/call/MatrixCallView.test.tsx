import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PropsWithChildren } from 'react';
import { expect, it, vi } from 'vitest';

import MatrixCallView from './MatrixCallView';

// One object, as the context is: the view's effects depend on its arrays.
const call = vi.hoisted(() => ({
  callState: 'error',
  error: 'Could not connect to the call.',
  credentials: null as { url: string; jwt: string } | null,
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
vi.mock('../useRoomMemberNames', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../useRoomMemberNames')>()),
  useRoomMemberImages: () => new Map(),
}));
vi.mock('@livekit/components-react', () => ({
  LiveKitRoom: ({ children }: PropsWithChildren) => <div>{children}</div>,
  RoomAudioRenderer: () => <div data-testid="voices" />,
}));
vi.mock('./CallStage', () => ({
  CallStage: () => <div data-testid="stage" />,
}));
vi.mock('./LocalScreenShareReporter', () => ({
  LocalScreenShareReporter: () => null,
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

// Moved to another window, a browser would not let it start again there.
it('keeps the sound on the page when the call moves', () => {
  call.credentials = { url: 'ws://sfu', jwt: 'jwt' };
  const { container } = render(<MatrixCallView />);
  expect(container).toContainElement(screen.getByTestId('stage'));
  expect(container).not.toContainElement(screen.getByTestId('voices'));
  call.credentials = null;
});
