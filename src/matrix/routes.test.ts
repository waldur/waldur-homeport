import { describe, expect, it } from 'vitest';

import { states } from './routes';

describe('chat-notification-settings route', () => {
  it('survives the login on a catalogue-only portal', () => {
    expect(
      states.find((state) => state.name === 'chat-notification-settings').data,
    ).toMatchObject({ auth: true, keepThroughLogin: true });
  });
});
