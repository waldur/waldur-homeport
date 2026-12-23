import type { ChatRequestModeEnum } from 'waldur-js-client';

import { runBlockStream } from '@/ai-assistant/lib/streaming/runBlockStream';
import { streamChat } from '@/ai-assistant/lib/streaming/streamChat';
import { MessageHandlerDependencies, UIBlock } from '@/ai-assistant/lib/types';
import { translate } from '@/i18n';

interface ParseAssistantStreamParams extends Pick<
  MessageHandlerDependencies,
  'setMessages'
> {
  input: string;
  assistantId: string;
  signal: AbortSignal;
  onStreamComplete?: () => void;
  threadUuid?: string;
  mode?: ChatRequestModeEnum;
  edit_message_uuid?: string;
  // The token of a VM order preview the user confirmed with its Create
  // button: the server then places the previewed order without the model.
  confirmationToken?: string;
}

interface ParseAssistantStreamResult {
  blocks: UIBlock[];
  threadUuid?: string;
  userMessageUuid?: string;
  assistantMessageUuid?: string;
}

export async function parseAssistantStream(
  params: ParseAssistantStreamParams,
): Promise<ParseAssistantStreamResult | undefined> {
  const {
    input,
    assistantId,
    signal,
    setMessages,
    onStreamComplete,
    threadUuid,
    mode,
    edit_message_uuid,
    confirmationToken,
  } = params;
  let receivedThreadUuid: string | undefined;
  let userMessageUuid: string | undefined;
  let assistantMessageUuid: string | undefined;

  const blocks = await runBlockStream({
    stream: streamChat(
      input,
      signal,
      threadUuid,
      mode,
      edit_message_uuid,
      confirmationToken,
    ),
    assistantId,
    signal,
    setMessages,
    captureMeta: (part) => {
      if (part.m) {
        if (part.m.thread_uuid && !receivedThreadUuid) {
          receivedThreadUuid = part.m.thread_uuid as string;
        }
        if (part.m.user_message_uuid) {
          userMessageUuid = part.m.user_message_uuid as string;
        }
        if (part.m.assistant_message_uuid) {
          assistantMessageUuid = part.m.assistant_message_uuid as string;
        }
      }
    },
    mapError: (error) =>
      error instanceof Error
        ? error.message
        : translate('An unknown error occurred'),
    onComplete: onStreamComplete,
  });

  return {
    blocks,
    threadUuid: receivedThreadUuid,
    userMessageUuid,
    assistantMessageUuid,
  };
}
