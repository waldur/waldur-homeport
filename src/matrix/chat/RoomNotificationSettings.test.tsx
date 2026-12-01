import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useNotify } from '@/store/notify';

import { RoomNotificationSettings } from './RoomNotificationSettings';

const h = vi.hoisted(() => ({
  matrixClient: {} as any,
  rooms: [] as any[],
  defaultLevel: 'mentions',
  setRoomNotificationLevel: vi.fn(),
  setDefaultRoomNotificationLevel: vi.fn(),
}));

vi.mock('./useMatrixClient', () => ({
  useMatrixClient: () => h.matrixClient,
}));

vi.mock('./useAllMatrixRooms', () => ({
  useAllMatrixRooms: () => ({ rooms: h.rooms, isLoading: false }),
}));

vi.mock('./notificationLevel', () => ({
  getDefaultRoomNotificationLevel: () => h.defaultLevel,
  setRoomNotificationLevel: (...a: any[]) => h.setRoomNotificationLevel(...a),
  setDefaultRoomNotificationLevel: (...a: any[]) =>
    h.setDefaultRoomNotificationLevel(...a),
}));

const room = (name: string, overrides = {}) => ({
  uuid: `uuid-${name}`,
  room_id: `!${name}:s`,
  room_name: name,
  state: 'active',
  notificationLevel: 'mentions',
  ...overrides,
});

const makeClient = () => {
  const listeners = new Set<() => void>();
  return {
    on: vi.fn((_event: string, fn: () => void) => listeners.add(fn)),
    removeListener: vi.fn((_event: string, fn: () => void) =>
      listeners.delete(fn),
    ),
    emitAccountData: () => listeners.forEach((fn) => fn()),
  };
};

const segment = (group: string, name: string) =>
  within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', {
    name,
  });

describe('RoomNotificationSettings', () => {
  beforeEach(() => {
    vi.mocked(useNotify().showSuccess).mockClear();
    vi.mocked(useNotify().showError).mockClear();
    h.matrixClient = {
      client: makeClient(),
      connectionState: 'connected',
      connect: vi.fn(),
      error: null,
    };
    h.rooms = [
      room('Project Beta', { notificationLevel: 'mute' }),
      room('Project Alpha', { notificationLevel: 'all' }),
      room('Old project', { state: 'archived' }),
    ];
    h.defaultLevel = 'mentions';
    h.setRoomNotificationLevel = vi.fn().mockResolvedValue(undefined);
    h.setDefaultRoomNotificationLevel = vi.fn().mockResolvedValue(undefined);
  });

  it("lists the active rooms by name with each one's level", () => {
    render(<RoomNotificationSettings />);
    const groups = screen
      .getAllByRole('radiogroup')
      .map((group) => group.getAttribute('aria-label'));
    expect(groups).toEqual([
      'Level for all rooms',
      'Level for Project Alpha',
      'Level for Project Beta',
    ]);
    expect(segment('Level for Project Alpha', 'All messages')).toBeChecked();
    expect(segment('Level for Project Beta', 'Mute')).toBeChecked();
    expect(segment('Level for all rooms', 'Mentions only')).toBeChecked();
  });

  it("sets a room's level", async () => {
    const user = userEvent.setup();
    render(<RoomNotificationSettings />);
    await user.click(segment('Level for Project Alpha', 'Mute'));
    await waitFor(() =>
      expect(h.setRoomNotificationLevel).toHaveBeenCalledWith(
        h.matrixClient.client,
        '!Project Alpha:s',
        'mute',
      ),
    );
    expect(useNotify().showSuccess).toHaveBeenCalledWith(
      'Notification level updated.',
    );
  });

  it('sets the level for all rooms', async () => {
    const user = userEvent.setup();
    render(<RoomNotificationSettings />);
    await user.click(segment('Level for all rooms', 'All messages'));
    await waitFor(() =>
      expect(h.setDefaultRoomNotificationLevel).toHaveBeenCalledWith(
        h.matrixClient.client,
        'all',
      ),
    );
  });

  // Picked in another tab or client, it arrives as account data.
  it('follows a default changed elsewhere', () => {
    render(<RoomNotificationSettings />);
    h.defaultLevel = 'all';
    act(() => h.matrixClient.client.emitAccountData());
    expect(segment('Level for all rooms', 'All messages')).toBeChecked();
  });

  it('says when a level could not be set', async () => {
    const user = userEvent.setup();
    h.setRoomNotificationLevel = vi.fn().mockRejectedValue(new Error('x'));
    render(<RoomNotificationSettings />);
    await user.click(segment('Level for Project Beta', 'All messages'));
    await waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith(
        'Could not update notification level.',
      ),
    );
    expect(useNotify().showSuccess).not.toHaveBeenCalled();
  });

  // Its name ends in the step and panel, which a cut-off row would hide.
  it('titles a discussion by its step, with its call beside', () => {
    h.rooms = [
      room('Big call · Review panel', {
        scope_type: 'step_discussion',
        scope_subtitle: 'Review panel',
      }),
    ];
    render(<RoomNotificationSettings />);
    expect(screen.getByText('Review panel')).toBeInTheDocument();
    expect(screen.getByText('Big call')).toBeInTheDocument();
    expect(
      screen.getByRole('radiogroup', {
        name: 'Level for Big call · Review panel',
      }),
    ).toBeInTheDocument();
  });

  // Drawn with the system table, so a screen reader can step through the
  // rooms row by row, each with its name and its level.
  it('lists each room as a row with its level', () => {
    h.rooms = [room('Alpha'), room('Beta')];
    render(<RoomNotificationSettings />);
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('Alpha')).toBeInTheDocument();
    expect(
      within(rows[0]).getByRole('radiogroup', { name: 'Level for Alpha' }),
    ).toBeInTheDocument();
  });

  it('offers no search for a handful of rooms', () => {
    render(<RoomNotificationSettings />);
    expect(screen.queryByPlaceholderText('Search rooms...')).toBeNull();
  });

  // A member of many projects finds a room by its name or its project's.
  it('finds a room by name among many', async () => {
    const user = userEvent.setup();
    h.rooms = ['One', 'Two', 'Three', 'Four', 'Five'].map((name) =>
      room(`Project ${name}`),
    );
    h.rooms.push(room('Lab', { room_name: '', scope_name: 'Quantum Lab' }));
    render(<RoomNotificationSettings />);

    await user.type(screen.getByPlaceholderText('Search rooms...'), 'quantum');
    expect(
      screen
        .getAllByRole('radiogroup')
        .map((group) => group.getAttribute('aria-label')),
    ).toEqual(['Level for all rooms', 'Level for Quantum Lab']);

    await user.clear(screen.getByPlaceholderText('Search rooms...'));
    await user.type(screen.getByPlaceholderText('Search rooms...'), 'nothing');
    expect(screen.getByText('No rooms match your search')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getAllByRole('radiogroup')).toHaveLength(7);
  });

  // Nothing else connects again: auto-connect starts only from idle.
  it.each([
    ['error', 'Could not connect to the chat server.'],
    ['disconnected', 'Could not connect to the chat server.'],
    ['ended', 'Your chat session has ended.'],
  ])('offers to reconnect when chat is %s', async (connectionState, text) => {
    const user = userEvent.setup();
    h.matrixClient = { ...h.matrixClient, client: null, connectionState };
    render(<RoomNotificationSettings />);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    // In the background: no room is focused, so none is marked read.
    expect(h.matrixClient.connect).toHaveBeenCalledWith(expect.any(String), {
      activate: false,
    });
  });

  it("says why it can't connect", () => {
    h.matrixClient = {
      ...h.matrixClient,
      client: null,
      connectionState: 'error',
      error: 'The homeserver is down.',
    };
    render(<RoomNotificationSettings />);
    expect(screen.getByText('The homeserver is down.')).toBeInTheDocument();
  });

  // The client is kept and the SDK retries the sync: Reload would do nothing.
  it('waits, saying why, while a lost sync reconnects', () => {
    h.matrixClient = {
      ...h.matrixClient,
      connectionState: 'error',
      error: 'Connection lost, reconnecting...',
    };
    render(<RoomNotificationSettings />);
    expect(
      screen.getByText('Connection lost, reconnecting...'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  // Chat starts only for a member of a room, so there is no client to keep
  // the levels in.
  it('says levels wait for a room when the user has none', () => {
    h.matrixClient = {
      ...h.matrixClient,
      client: null,
      connectionState: 'idle',
    };
    h.rooms = [room('Old project', { state: 'archived' })];
    render(<RoomNotificationSettings />);
    expect(screen.getByText('No conversations yet')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();
  });

  it('keeps the level for all rooms with no room to list', () => {
    h.rooms = [];
    render(<RoomNotificationSettings />);
    expect(segment('Level for all rooms', 'Mentions only')).toBeChecked();
    expect(screen.getByText('No conversations yet')).toBeInTheDocument();
  });

  // Mute lives in push rules, which can't be read before the initial sync.
  it('shows no levels before the client has synced', () => {
    h.matrixClient = { client: makeClient(), connectionState: 'connecting' };
    render(<RoomNotificationSettings />);
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});
