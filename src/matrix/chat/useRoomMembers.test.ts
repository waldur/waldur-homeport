import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useRoomMembers } from './useRoomMembers';

const h = vi.hoisted(() => ({
  client: null as any,
  activeRoomId: null as string | null,
}));

vi.mock('./useMatrixClient', () => ({
  useMatrixClient: () => ({
    client: h.client,
    activeRoomId: h.activeRoomId,
    activeRoomUuid: h.activeRoomId ? 'room-uuid' : null,
  }),
}));

vi.mock('./useRoomMemberNames', () => ({
  useRoomMemberNames: () => new Map(),
  useRoomMemberImages: () => new Map(),
  useRoomMemberRoles: () => new Map([['@mart:s', 'Panel chair']]),
}));

const fakeRoom = {
  getJoinedMembers: () => [
    { userId: '@mart:s', name: 'Mart Tamm', membership: 'join', powerLevel: 0 },
    {
      userId: '@bot:s',
      name: 'AI Assistant',
      membership: 'join',
      powerLevel: 100,
    },
  ],
  getMembersWithMembership: (membership: string) =>
    membership === 'invite'
      ? [
          {
            userId: '@lea:s',
            name: 'Lea Eichenbaum',
            membership: 'invite',
            powerLevel: 0,
          },
        ]
      : [],
};

beforeEach(() => {
  h.client = { getRoom: () => fakeRoom };
  h.activeRoomId = '!room:s';
});

describe('useRoomMembers', () => {
  it('returns an empty list when the client is not connected', () => {
    h.client = null;
    h.activeRoomId = null;
    const { result } = renderHook(() => useRoomMembers());
    expect(result.current).toEqual([]);
  });

  it('lists joined members before invited members', () => {
    const { result } = renderHook(() => useRoomMembers());
    expect(result.current.map((m) => m.userId)).toEqual([
      '@bot:s',
      '@mart:s',
      '@lea:s',
    ]);
  });

  it('takes each member power level from the SDK', () => {
    const { result } = renderHook(() => useRoomMembers());
    const bot = result.current.find((m) => m.userId === '@bot:s');
    expect(bot?.powerLevel).toBe(100);
  });

  it('ranks a room creator above every level, as room version 12 does', () => {
    // A v12 creator is left out of the power-level table: the SDK gives the
    // member Infinity, which the table alone would read as 0.
    h.client = {
      getRoom: () => ({
        ...fakeRoom,
        getJoinedMembers: () => [
          { userId: '@mart:s', membership: 'join', powerLevel: 50 },
          { userId: '@bot:s', membership: 'join', powerLevel: Infinity },
        ],
        getMembersWithMembership: () => [],
      }),
    };
    const { result } = renderHook(() => useRoomMembers());
    expect(result.current.map((m) => [m.userId, m.powerLevel])).toEqual([
      ['@bot:s', Infinity],
      ['@mart:s', 50],
    ]);
  });

  it('carries what each member takes part as, where the room names it', () => {
    const { result } = renderHook(() => useRoomMembers());
    const byId = Object.fromEntries(
      result.current.map((m) => [m.userId, m.roleLabel]),
    );
    expect(byId['@mart:s']).toBe('Panel chair');
    expect(byId['@lea:s']).toBeUndefined();
  });
});
