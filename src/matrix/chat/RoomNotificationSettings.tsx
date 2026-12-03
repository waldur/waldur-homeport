import { FC, useEffect, useMemo, useState } from 'react';

import {
  SegmentedControl,
  SegmentedControlOption,
  Table,
  TableBody,
  TableCell,
  TableRow,
} from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { FilterBox } from '@/form/FilterBox';
import { translate } from '@/i18n';
import { NoResult } from '@/navigation/header/search/NoResult';
import { useNotify } from '@/store/notify';

import { MatrixSyncStatus } from './MatrixSyncStatus';
import {
  getDefaultRoomNotificationLevel,
  RoomNotificationLevel,
  setDefaultRoomNotificationLevel,
  setRoomNotificationLevel,
} from './notificationLevel';
import { roomTitle } from './roomKind';
import { useAllMatrixRooms } from './useAllMatrixRooms';
import { useMatrixClient } from './useMatrixClient';

type DefaultLevel = Exclude<RoomNotificationLevel, 'mute'>;

// A handful of rooms is read at a glance; more are found by name.
const SEARCH_FROM = 6;

const getDefaultOptions = (): SegmentedControlOption<DefaultLevel>[] => [
  { value: 'all', label: translate('All messages') },
  { value: 'mentions', label: translate('Mentions only') },
];

const getRoomOptions = (): SegmentedControlOption<RoomNotificationLevel>[] => [
  ...getDefaultOptions(),
  { value: 'mute', label: translate('Mute') },
];

/**
 * The level every room follows unless set on its own, and each room's level.
 * Levels are the account's, so they hold in every browser.
 */
export const RoomNotificationSettings: FC = () => {
  const { client, connectionState, connect, error } = useMatrixClient();
  const { rooms, isLoading } = useAllMatrixRooms();
  const { showSuccess, showError } = useNotify();
  // The room being written, or 'default'.
  const [saving, setSaving] = useState<string | null>(null);

  // Push rules, which hold Mute, exist only once the initial sync completes.
  const ready = Boolean(client && connectionState === 'connected');

  const [defaultLevel, setDefaultLevel] = useState<DefaultLevel>('mentions');
  useEffect(() => {
    if (!ready) return;
    const sync = () => setDefaultLevel(getDefaultRoomNotificationLevel(client));
    sync();
    client.on('accountData' as any, sync);
    return () => {
      client.removeListener('accountData' as any, sync);
    };
  }, [ready, client]);

  const [search, setSearch] = useState('');

  const activeRooms = useMemo(
    () =>
      rooms
        .filter((room) => room.state === 'active' && room.room_id)
        .sort((a, b) => (a.room_name || '').localeCompare(b.room_name || '')),
    [rooms],
  );

  const shownRooms = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return activeRooms;
    return activeRooms.filter((room) =>
      [room.room_name, room.scope_name].some((name) =>
        name?.toLowerCase().includes(query),
      ),
    );
  }, [activeRooms, search]);

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (!ready) {
    // Chat starts only for a member of a room (useMatrixAutoConnect), and
    // without a client there is nowhere to keep even the default level.
    const memberRoom = rooms.find((room) => room.state === 'active');
    if (!memberRoom) {
      return (
        <NoResult
          title={translate('No conversations yet')}
          message={translate(
            'Notification levels can be set once you are a member of a chat room.',
          )}
          noAction
        />
      );
    }
    // A lost sync keeps its client, and the SDK retries it on its own.
    if (connectionState === 'error' && client) {
      return (
        <>
          <MatrixSyncStatus state={connectionState} error={error} />
          <LoadingSpinner />
        </>
      );
    }
    // Auto-connect starts only from idle: from these, nothing else retries.
    if (
      connectionState === 'error' ||
      connectionState === 'disconnected' ||
      connectionState === 'ended'
    ) {
      return (
        <LoadingErred
          // In the background, as on app load: focusing a room marks it read.
          loadData={() => connect(memberRoom.uuid, { activate: false })}
          message={
            connectionState === 'ended'
              ? translate('Your chat session has ended.')
              : error || translate('Could not connect to the chat server.')
          }
        />
      );
    }
    return <LoadingSpinner />;
  }

  const write = async (key: string, change: () => Promise<void>) => {
    setSaving(key);
    try {
      await change();
      showSuccess(translate('Notification level updated.'));
    } catch {
      showError(translate('Could not update notification level.'));
    } finally {
      setSaving(null);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between gap-3 pb-4">
        <div className="min-w-0">
          <div className="font-medium">{translate('All rooms')}</div>
          <div className="text-quaternary text-sm">
            {translate("Every room you haven't set on its own follows this.")}
          </div>
        </div>
        <SegmentedControl<DefaultLevel>
          aria-label={translate('Level for all rooms')}
          options={getDefaultOptions()}
          value={defaultLevel}
          onValueChange={(level) =>
            write('default', () =>
              setDefaultRoomNotificationLevel(client, level),
            )
          }
          disabled={saving !== null}
          size="sm"
          className="shrink-0"
        />
      </div>
      {activeRooms.length >= SEARCH_FROM && (
        <FilterBox
          type="search"
          placeholder={translate('Search rooms...')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="mb-2"
        />
      )}
      {activeRooms.length === 0 && (
        <NoResult
          title={translate('No conversations yet')}
          message={translate(
            'Rooms for your projects, and for the discussions of the workflow steps you work on, appear here.',
          )}
          noAction
        />
      )}
      {shownRooms.length === 0 && search.trim() && (
        <NoResult
          title={translate('No rooms match your search')}
          callback={() => setSearch('')}
          buttonTitle={translate('Clear search')}
        />
      )}
      {/* Tall enough for a handful; a member of many projects scrolls. */}
      {shownRooms.length > 0 && (
        <div className="max-h-80 overflow-y-auto border-t border-t-secondary">
          <Table scrollable={false}>
            <TableBody>
              {shownRooms.map((room) => {
                const name = room.room_name || room.scope_name;
                const { title, context } = roomTitle(
                  name,
                  room.scope_type,
                  room.scope_subtitle,
                );
                return (
                  <TableRow key={room.uuid} hoverable={false}>
                    <TableCell className="ps-0 max-w-0 w-full">
                      <div className="truncate">{title}</div>
                      {context && (
                        <div className="truncate text-xs text-tertiary">
                          {context}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="pe-0 text-end">
                      <SegmentedControl<RoomNotificationLevel>
                        aria-label={translate('Level for {room}', {
                          room: name,
                        })}
                        options={getRoomOptions()}
                        value={room.notificationLevel}
                        onValueChange={(level) =>
                          write(room.room_id, () =>
                            setRoomNotificationLevel(
                              client,
                              room.room_id,
                              level,
                            ),
                          )
                        }
                        disabled={saving !== null}
                        size="sm"
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
};
