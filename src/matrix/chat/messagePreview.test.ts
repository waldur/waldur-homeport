import { MatrixEvent } from 'matrix-js-sdk';
import { describe, expect, it } from 'vitest';

import { messagePreview, PREVIEW_MAX_LENGTH } from './messagePreview';

const ALICE = '@alice:example.org';

const message = (content: Record<string, unknown>, id = '$msg') =>
  new MatrixEvent({
    type: 'm.room.message',
    room_id: '!room:example.org',
    event_id: id,
    sender: ALICE,
    origin_server_ts: 1000,
    content,
  });

describe('messagePreview', () => {
  it('cuts long text to one line', () => {
    const words = 'lorem ipsum dolor sit amet '.repeat(10);
    const preview = messagePreview(
      message({ msgtype: 'm.text', body: `First line\n\n\t${words}` }),
    );
    expect(preview).toHaveLength(PREVIEW_MAX_LENGTH);
    expect(preview).toMatch(/^First line lorem ipsum/);
    expect(preview).not.toMatch(/\s{2}|\n|\t/);
    expect(preview.endsWith('…')).toBe(true);
  });

  it('keeps text at exactly the limit', () => {
    const body = 'a'.repeat(PREVIEW_MAX_LENGTH);
    expect(messagePreview(message({ msgtype: 'm.notice', body }))).toBe(body);
    expect(
      messagePreview(message({ msgtype: 'm.notice', body: `${body}b` })),
    ).toBe(`${'a'.repeat(PREVIEW_MAX_LENGTH - 1)}…`);
  });

  it('never splits an emoji when cutting', () => {
    const preview = messagePreview(
      message({ msgtype: 'm.emote', body: '😀'.repeat(150) }),
    );
    // Counted in code points, so each emoji is one character.
    expect(Array.from(preview)).toHaveLength(PREVIEW_MAX_LENGTH);
    expect(preview).toBe(`${'😀'.repeat(PREVIEW_MAX_LENGTH - 1)}…`);
  });

  it('strips the reply fallback', () => {
    const reply = message({
      msgtype: 'm.text',
      body: `> <${ALICE}> Is the cluster down?\n> It was slow\n\nIt's back now`,
      'm.relates_to': { 'm.in_reply_to': { event_id: '$parent' } },
    });
    expect(messagePreview(reply)).toBe("It's back now");
  });

  it('shows what an edited message says now', () => {
    const original = message({ msgtype: 'm.text', body: 'Meeting at 10' });
    const edit = message(
      {
        msgtype: 'm.text',
        body: '* Meeting at 11',
        'm.new_content': { msgtype: 'm.text', body: 'Meeting at 11' },
        'm.relates_to': { rel_type: 'm.replace', event_id: '$msg' },
      },
      '$edit',
    );
    original.makeReplaced(edit);
    expect(messagePreview(original)).toBe('Meeting at 11');
  });

  it('attachment says sent a file', () => {
    for (const msgtype of ['m.image', 'm.file', 'm.audio', 'm.video']) {
      expect(messagePreview(message({ msgtype, body: 'report.pdf' }))).toBe(
        'sent a file',
      );
    }
  });

  it('unknown type is empty', () => {
    expect(
      messagePreview(message({ msgtype: 'm.location', body: 'geo:0,0' })),
    ).toBe('');
    expect(messagePreview(message({ msgtype: 'm.text', body: 42 }))).toBe('');
    expect(
      messagePreview(
        new MatrixEvent({
          type: 'm.room.topic',
          room_id: '!room:example.org',
          sender: ALICE,
          state_key: '',
          content: { topic: 'Ops' },
        }),
      ),
    ).toBe('');
  });
});
