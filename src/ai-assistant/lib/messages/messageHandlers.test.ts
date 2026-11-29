import { AppendMessage } from '@assistant-ui/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearConfirmationTokens,
  isConfirmationSent,
  markConfirmationSent,
} from '@/ai-assistant/lib/blocks/confirmationTokens';
import { MessageHandlerDependencies } from '@/ai-assistant/lib/types';

import { createOnNew } from './messageHandlers';

const parseAssistantStream = vi.hoisted(() => vi.fn());

vi.mock('@/ai-assistant/lib/streaming/parseAssistantStream', () => ({
  parseAssistantStream,
}));

const deps = (): MessageHandlerDependencies => ({
  messages: [],
  setMessages: vi.fn(),
  setIsRunning: vi.fn(),
  currentThreadId: 'local-1',
  setThreadList: vi.fn(),
  createController: () => new AbortController(),
  cleanupController: vi.fn(),
  abortThread: vi.fn(),
  getBackendThreadId: () => 'thread-uuid',
  setBackendThreadId: vi.fn(),
});

const message = (text: string, custom?: Record<string, unknown>) =>
  ({
    role: 'user',
    content: [{ type: 'text', text }],
    parentId: null,
    sourceId: null,
    runConfig: custom ? { custom } : undefined,
    attachments: [],
  }) as unknown as AppendMessage;

describe('createOnNew', () => {
  beforeEach(() => {
    parseAssistantStream.mockReset();
    parseAssistantStream.mockResolvedValue({ blocks: [] });
    clearConfirmationTokens();
  });

  it("sends the Create button's token with the preview's thread", async () => {
    await createOnNew(deps())(
      message('Create', { confirmation_token: 'secret-token' }),
    );

    expect(parseAssistantStream).toHaveBeenCalledWith(
      expect.objectContaining({
        input: 'Create',
        threadUuid: 'thread-uuid',
        confirmationToken: 'secret-token',
      }),
    );
    expect(parseAssistantStream.mock.calls[0][0]).not.toHaveProperty(
      'mode',
      expect.anything(),
    );
  });

  it('sends no token for a typed message', async () => {
    await createOnNew(deps())(message('yes'));

    expect(parseAssistantStream).toHaveBeenCalledWith(
      expect.objectContaining({ input: 'yes', confirmationToken: undefined }),
    );
  });

  it('offers Create again when the confirmation placed no order', async () => {
    markConfirmationSent('secret-token');
    parseAssistantStream.mockResolvedValue({
      blocks: [
        {
          id: 'b',
          key: 'vm_order',
          content: '',
          status: 'complete',
          order_status: 'error',
          error: 'You do not have permission to create orders.',
        },
      ],
    });

    await createOnNew(deps())(
      message('Create', { confirmation_token: 'secret-token' }),
    );

    expect(isConfirmationSent('secret-token')).toBe(false);
  });

  it('offers Create again when the stream failed', async () => {
    markConfirmationSent('secret-token');
    parseAssistantStream.mockRejectedValue(new Error('network'));

    await expect(
      createOnNew(deps())(
        message('Create', { confirmation_token: 'secret-token' }),
      ),
    ).rejects.toThrow('network');

    expect(isConfirmationSent('secret-token')).toBe(false);
  });

  it('keeps the token spent once the order was placed', async () => {
    markConfirmationSent('secret-token');
    parseAssistantStream.mockResolvedValue({
      blocks: [
        {
          id: 'b',
          key: 'vm_order',
          content: '',
          status: 'complete',
          order_status: 'success',
          order_id: 'order-1',
        },
      ],
    });

    await createOnNew(deps())(
      message('Create', { confirmation_token: 'secret-token' }),
    );

    expect(isConfirmationSent('secret-token')).toBe(true);
  });
});
