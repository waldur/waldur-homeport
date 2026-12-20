import { useCallback, useEffect, useState } from 'react';

import { translate } from '@/i18n';

import {
  buildTextContent,
  MentionCandidate,
  ROOM_MENTION,
  TextContent,
  withMentions,
} from '../messageContent';
import { useMatrixClient } from '../useMatrixClient';

import { useMatrixCall } from './useMatrixCall';

const askText = (mentions: string) =>
  translate('{mentions}, join the call', { mentions });

/**
 * Asks the call room's members to join, by mentioning them in the chat, and
 * remembers who was asked, so that nobody is notified twice in one call. Held
 * by the call view rather than the list, which closes, or the connected call,
 * which a dropped connection unmounts until Retry.
 */
export function useAskToJoin() {
  const { client } = useMatrixClient();
  const { callRoomId, callMembers } = useMatrixCall();
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState(false);

  const forget = useCallback((userIds: string[]) => {
    setAsked((prev) =>
      userIds.some((id) => prev.has(id))
        ? new Set([...prev].filter((id) => !userIds.includes(id)))
        : prev,
    );
  }, []);

  useEffect(() => setAsked(new Set()), [callRoomId]);

  // Whoever joined has answered: should they leave, they can be asked again.
  useEffect(
    () => forget(callMembers.map((m) => m.userId)),
    [callMembers, forget],
  );

  // Whether the message was sent.
  const send = async (people: MentionCandidate[], content: TextContent) => {
    if (!client || !callRoomId) return false;
    const userIds = people.map((p) => p.userId);
    setFailed(false);
    // Before the send, so a double click asks once.
    setAsked((prev) => new Set([...prev, ...userIds]));
    try {
      await client.sendMessage(callRoomId, content as any);
      return true;
    } catch {
      forget(userIds);
      setFailed(true);
      return false;
    }
  };

  const askPeople = (people: MentionCandidate[]) => {
    const text = askText(people.map((p) => `@${p.displayName}`).join(', '));
    // Mentions go by name, and members may share one: only those picked are
    // candidates, and each of them is mentioned whatever the names matched.
    return send(
      people,
      withMentions(
        buildTextContent(text, people),
        people.map((p) => p.userId),
      ),
    );
  };

  const askEveryone = (people: MentionCandidate[]) =>
    send(people, {
      msgtype: 'm.text',
      body: askText(ROOM_MENTION),
      'm.mentions': { room: true },
    });

  // `@room` would also notify those already asked or in the call. Named one by one, the
  // rest of a large room would fill the chat.
  const askTheRest = (people: MentionCandidate[]) =>
    send(
      people,
      withMentions(
        { msgtype: 'm.text', body: askText(translate('Everyone else')) },
        people.map((p) => p.userId),
      ),
    );

  return { asked, failed, askPeople, askEveryone, askTheRest };
}

export type AskToJoin = ReturnType<typeof useAskToJoin>;
