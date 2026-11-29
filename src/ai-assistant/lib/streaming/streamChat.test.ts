import { describe, expect, it, vi } from 'vitest';
import { chatStream } from 'waldur-js-client';

import { streamChat } from './streamChat';

describe('streamChat', () => {
  it('sends the confirmation token in the request body', async () => {
    vi.mocked(chatStream).mockResolvedValue({
      data: new ReadableStream({ start: (c) => c.close() }),
    } as never);

    const frames = streamChat(
      'Create',
      undefined,
      'thread-uuid',
      undefined,
      undefined,
      'secret-token',
    );
    for await (const _ of frames) {
      // drain
    }

    expect(chatStream).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          input: 'Create',
          thread_uuid: 'thread-uuid',
          mode: undefined,
          edit_message_uuid: undefined,
          confirmation_token: 'secret-token',
        },
      }),
    );
  });
});
