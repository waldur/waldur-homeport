import { EventEmitter } from 'node:events';

import { act, renderHook } from '@testing-library/react';
import { ClientEvent, RoomStateEvent } from 'matrix-js-sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CALL_MEMBER_EVENT } from './callMembership';
import { useCallMemberEvents } from './useCallMemberEvents';

const useMatrixClientMock = vi.fn();
vi.mock('../useMatrixClient', () => ({
  useMatrixClient: () => useMatrixClientMock(),
}));

const memberNames = new Map<string, string>();
vi.mock('../useRoomMemberNames', () => ({
  useRoomMemberNames: () => memberNames,
}));

const ROOM_ID = '!r1:localhost';

function roomInCall(roomId = ROOM_ID) {
  return {
    roomId,
    currentState: {
      getStateEvents: () => [
        {
          getContent: () => ({
            memberships: [
              {
                device_id: 'bob-dev',
                created_ts: Date.now(),
                expires: 60_000,
              },
            ],
          }),
          getSender: () => '@bob:localhost',
        },
      ],
    },
    getMember: () => null,
  };
}

const callMemberEvent = {
  getRoomId: () => ROOM_ID,
  getType: () => CALL_MEMBER_EVENT,
};

function buildClient() {
  const rooms = new Map<string, any>();
  return Object.assign(new EventEmitter(), {
    rooms,
    getUserId: () => '@me:localhost',
    getDeviceId: () => 'my-device',
    getRoom: (id: string) => rooms.get(id) ?? null,
  });
}

describe('useCallMemberEvents', () => {
  beforeEach(() => {
    useMatrixClientMock.mockReset();
  });

  it('finds a running call when the room is stored after its state events', () => {
    const client = buildClient();
    useMatrixClientMock.mockReturnValue({ client });
    const { result } = renderHook(() => useCallMemberEvents(ROOM_ID, 'uuid'));

    // The order of matrix-js-sdk's first sync.
    const room = roomInCall();
    act(() => {
      client.emit(RoomStateEvent.Events, callMemberEvent);
      client.rooms.set(ROOM_ID, room);
      client.emit(ClientEvent.Room, room);
    });

    expect(result.current.callMembers.map((m) => m.userId)).toEqual([
      '@bob:localhost',
    ]);
    expect(result.current.isOtherMemberInCall()).toBe(true);
  });

  it('stops listening when unmounted', () => {
    const client = buildClient();
    useMatrixClientMock.mockReturnValue({ client });
    const { unmount } = renderHook(() => useCallMemberEvents(ROOM_ID, 'uuid'));

    unmount();

    expect(client.eventNames()).toEqual([]);
  });
});
