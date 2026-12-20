import { CheckIcon, UserPlusIcon } from '@phosphor-icons/react';
import { FC, useState } from 'react';

import {
  Avatar,
  BaseButton,
  Checkbox,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from 'waldur-ui';

import { FilterBox } from '@/form/FilterBox';
import { translate } from '@/i18n';

import { getChatAvatarClass } from '../chatColors';
import {
  MentionCandidate,
  ROOM_MENTION_CONFIRM_MIN_MEMBERS,
} from '../messageContent';
import { useCanMentionRoom } from '../useCanMentionRoom';
import { useMatrixClient } from '../useMatrixClient';
import { useMentionCandidates } from '../useMentionCandidates';
import { useRoomMemberImages } from '../useRoomMemberNames';

import { AskToJoin } from './useAskToJoin';
import { useMatrixCall } from './useMatrixCall';

const SEARCH_MIN_PEOPLE = 8;

// Who has muted the chat is theirs to know, so this names nobody.
const mutedHint = () =>
  translate("People who muted this chat won't be notified.");

const Person: FC<{ person: MentionCandidate; image?: string }> = ({
  person,
  image,
}) => (
  <span className="flex min-w-0 items-center gap-2">
    <Avatar
      name={person.displayName}
      src={image}
      size={24}
      className="shrink-0"
      fallbackClassName={getChatAvatarClass(person.userId)}
    />
    <span className="truncate" title={person.displayName}>
      {person.displayName}
    </span>
  </span>
);

const AskToJoinList: FC<{ ask: AskToJoin }> = ({ ask }) => {
  const { asked, failed, askPeople, askEveryone, askTheRest } = ask;
  const { userId: myId } = useMatrixClient();
  const { callRoomId, callRoomUuid, callMembers } = useMatrixCall();
  const members = useMentionCandidates({
    roomId: callRoomId,
    roomUuid: callRoomUuid,
  });
  const images = useRoomMemberImages(callRoomUuid ?? undefined);
  const canMentionRoom = useCanMentionRoom(callRoomId);
  const [query, setQuery] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [pickedIds, setPickedIds] = useState<ReadonlySet<string>>(new Set());

  const inCall = new Set(callMembers.map((m) => m.userId));
  const people = members.filter((m) => !inCall.has(m.userId));
  const shown = people.filter((m) =>
    m.displayName.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const unasked = people.filter((m) => !asked.has(m.userId));
  // `@room` reaches everyone in the room, so only while all are still to ask.
  // Someone new to the room can be in the call before they are in `members`.
  const askAll =
    unasked.length === members.length &&
    callMembers.every((m) => m.userId === myId);

  // Or it would be back, unasked for, when someone leaves the call.
  if (confirming && !unasked.length) setConfirming(false);

  // Someone picked may have joined the call since.
  const picked = unasked.filter((m) => pickedIds.has(m.userId));
  const pick = (userId: string, on: boolean) => {
    setConfirming(false);
    setPickedIds((prev) => {
      // Everyone shows as ticked then, so unticking one leaves the others.
      const next = new Set(confirming ? unasked.map((m) => m.userId) : prev);
      if (on) next.add(userId);
      else next.delete(userId);
      return next;
    });
  };
  const askPicked = async () => {
    setConfirming(false);
    // Kept after a failure, so a retry is one click.
    if (await askPeople(picked)) setPickedIds(new Set());
  };

  const confirmEveryone = () => {
    // Shows everyone it is about.
    setQuery('');
    setConfirming(true);
  };

  const notifyEveryone = () => {
    setConfirming(false);
    void (askAll ? askEveryone(unasked) : askTheRest(unasked));
  };

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div>
        <div className="text-base font-semibold">
          {translate('Ask to join')}
        </div>
        <div className="text-sm text-quaternary">
          {translate('They get a notification to join the call.')}
        </div>
      </div>
      {people.length >= SEARCH_MIN_PEOPLE && (
        <FilterBox
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={translate('Search people')}
          aria-label={translate('Search people')}
        />
      )}
      {shown.length > 0 ? (
        <ul className="-mx-2 my-0 flex max-h-60 list-none flex-col overflow-y-auto p-0">
          {shown.map((person) => {
            const row =
              'flex min-h-10 items-center justify-between gap-3 rounded-md px-2';
            const label = (
              <Person person={person} image={images.get(person.userId)} />
            );
            return (
              <li key={person.userId} className="shrink-0">
                {asked.has(person.userId) ? (
                  <div className={row}>
                    {label}
                    <span className="flex shrink-0 items-center gap-1 text-sm text-tertiary">
                      <CheckIcon size={16} weight="bold" />
                      {translate('Asked')}
                    </span>
                  </div>
                ) : (
                  <label className={`${row} cursor-pointer hover:bg-tertiary`}>
                    {label}
                    <Checkbox
                      aria-label={person.displayName}
                      checked={confirming || pickedIds.has(person.userId)}
                      onCheckedChange={(on) => pick(person.userId, on)}
                    />
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="text-sm text-tertiary">
          {people.length
            ? translate('Nobody matches your search.')
            : members.length
              ? translate('Everyone in this chat is already in the call.')
              : translate('There is nobody else in this chat yet.')}
        </div>
      )}
      {failed && (
        <div role="alert" className="text-sm text-danger">
          {translate('Could not send the message. Please try again.')}
        </div>
      )}
      {confirming ? (
        // Here rather than in a dialog, which a fullscreen call hides. Cancel
        // takes the place of the button that opened this, so a double click
        // notifies nobody.
        <div className="flex flex-col gap-3">
          <div className="text-sm">
            {unasked.length > 1
              ? translate('Notify {count} people?', { count: unasked.length })
              : translate('Notify 1 person?')}
          </div>
          <div className="flex gap-3">
            <BaseButton
              variant="tertiary"
              className="flex-1"
              label={translate('Cancel')}
              onClick={() => setConfirming(false)}
            />
            <BaseButton
              variant="primary"
              className="flex-1"
              label={translate('Notify')}
              onClick={notifyEveryone}
            />
          </div>
        </div>
      ) : unasked.length > 0 ? (
        <div className="flex gap-3">
          {canMentionRoom && (
            <BaseButton
              variant="tertiary"
              className="flex-1"
              tooltip={mutedHint()}
              label={
                askAll
                  ? translate('Notify everyone')
                  : translate('Notify the rest')
              }
              onClick={() =>
                unasked.length + 1 >= ROOM_MENTION_CONFIRM_MIN_MEMBERS
                  ? confirmEveryone()
                  : notifyEveryone()
              }
            />
          )}
          <BaseButton
            variant="primary"
            className="flex-1"
            disabled={!picked.length}
            tooltip={
              picked.length
                ? mutedHint()
                : translate('Select who to ask first.')
            }
            label={
              picked.length > 1
                ? translate('Ask {count} people', { count: picked.length })
                : translate('Ask')
            }
            onClick={() => void askPicked()}
          />
        </div>
      ) : (
        people.length > 0 && (
          <div className="text-sm text-tertiary">
            {translate('Everyone has been asked to join.')}
          </div>
        )
      )}
    </div>
  );
};

interface AskToJoinMenuProps {
  ask: AskToJoin;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where the list renders, if not in <body>; see CallSettingsMenu. */
  container?: HTMLElement | null;
}

/**
 * In-call button that lists the room's members who are not in the call and
 * mentions those picked in one message, so that toasts, pushes and mail tell
 * them as they do of any mention.
 */
export const AskToJoinMenu: FC<AskToJoinMenuProps> = ({
  ask,
  open,
  onOpenChange,
  container,
}) => (
  <Popover open={open} onOpenChange={onOpenChange}>
    <Tooltip label={translate('Ask to join')}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="lk-button"
          aria-label={translate('Ask to join')}
        >
          <UserPlusIcon size={20} weight="bold" />
        </button>
      </PopoverTrigger>
    </Tooltip>
    <PopoverContent
      container={container ?? undefined}
      side="top"
      sideOffset={8}
      collisionPadding={8}
      // The docked call is outside the drawer's React tree; see
      // CallSettingsMenu.
      data-dialog-inside=""
      className="max-h-(--radix-popover-content-available-height) w-[340px] overflow-y-auto p-4"
    >
      <AskToJoinList ask={ask} />
    </PopoverContent>
  </Popover>
);
