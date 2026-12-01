import { beforeEach, describe, expect, it } from 'vitest';

import { UIBlock } from '@/ai-assistant/lib/types';

import { updateBlocks } from './blockManager';
import {
  clearConfirmationTokens,
  confirmationTokenFor,
} from './confirmationTokens';

const stream = (parts: Record<string, unknown>[]) =>
  parts.reduce<UIBlock[]>((blocks, part) => updateBlocks(blocks, part), []);

const previewFrame = {
  k: 'vm_order',
  status: 'preview',
  name: 'web-1',
  offering: 'OpenStack Riga',
  network: 'net / subnet (10.0.0.0/24)',
  system_volume_size: 20,
  security_groups: ['default'],
  ssh_key_name: 'laptop',
  has_user_data: true,
  user_data: 'echo hi',
  user_data_excerpt: 'echo hi',
  price: '10.00 EUR per day',
  price_components: ['Licenses: 2 × 3.00 = 6.00 EUR per day'],
  confirmation_token: 'secret-token',
  confirmation_expires_at: '2026-11-29T12:15:00.000000+00:00',
};

describe('updateBlocks with vm_order', () => {
  beforeEach(() => clearConfirmationTokens());

  it('keeps every card field and the token of a live preview', () => {
    const [block] = stream([previewFrame]);

    expect(block).toMatchObject({
      key: 'vm_order',
      order_status: 'preview',
      offering: 'OpenStack Riga',
      network: 'net / subnet (10.0.0.0/24)',
      system_volume_size: 20,
      security_groups: ['default'],
      ssh_key_name: 'laptop',
      has_user_data: true,
      user_data: 'echo hi',
      user_data_excerpt: 'echo hi',
      price: '10.00 EUR per day',
      price_components: ['Licenses: 2 × 3.00 = 6.00 EUR per day'],
      confirmation_token: 'secret-token',
      confirmation_expires_at: previewFrame.confirmation_expires_at,
    });
  });

  it('fills the loading card when the preview lands', () => {
    const blocks = stream([{ k: 'load', t: 'vm_order' }, previewFrame]);

    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({
      key: 'vm_order',
      name: 'web-1',
      confirmation_token: 'secret-token',
    });
  });

  it('keeps two previews of one model call apart', () => {
    const blocks = stream([
      { k: 'load', t: 'tool' },
      {
        ...previewFrame,
        name: 'web-1',
        confirmation_token: 'token-a',
        confirmation_expires_at: '2026-11-29T12:15:00.000001+00:00',
      },
      { k: 'load', t: 'tool' },
      {
        k: 'vm_order',
        status: 'preview',
        name: 'web-2',
        ssh_key_name: null,
        security_groups: null,
        has_user_data: false,
        user_data: null,
        confirmation_token: 'token-b',
        confirmation_expires_at: '2026-11-29T12:15:00.000002+00:00',
      },
    ]);

    const cards = blocks.filter((block) => block.key === 'vm_order');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({
      name: 'web-1',
      confirmation_token: 'token-a',
      ssh_key_name: 'laptop',
      has_user_data: true,
    });
    // B inherits nothing from A.
    expect(cards[1]).toMatchObject({
      name: 'web-2',
      confirmation_token: 'token-b',
      has_user_data: false,
    });
    expect(cards[1].ssh_key_name).toBeUndefined();
    expect(cards[1].security_groups).toBeUndefined();
    expect(cards[1].user_data).toBeUndefined();
    expect(cards[1].offering).toBeUndefined();
  });

  it('keeps two previews apart even without a load frame between them', () => {
    const blocks = stream([
      { ...previewFrame, confirmation_token: 'token-a' },
      { k: 'vm_order', status: 'preview', confirmation_token: 'token-b' },
    ]);

    expect(blocks).toHaveLength(2);
    expect(blocks[1].name).toBeUndefined();
  });

  it('continues a card with frames of the same preview', () => {
    const blocks = stream([
      { ...previewFrame, preview_id: 'p1' },
      { k: 'vm_order', preview_id: 'p1', message: 'Ready.' },
    ]);

    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({
      name: 'web-1',
      message: 'Ready.',
      preview_id: 'p1',
    });
  });

  it('finds the token of a refetched preview by its preview_id', () => {
    stream([{ ...previewFrame, preview_id: 'p1' }]);

    expect(confirmationTokenFor({ preview_id: 'p1' })).toBe('secret-token');
    expect(confirmationTokenFor({ preview_id: 'p2' })).toBeUndefined();
  });

  it('finds the token again for the stored copy of the preview', () => {
    stream([previewFrame]);
    // The refetched block has the expiry but never the token.
    const stored = {
      confirmation_expires_at: previewFrame.confirmation_expires_at,
    };

    expect(confirmationTokenFor(stored)).toBe('secret-token');
    expect(
      confirmationTokenFor({
        confirmation_expires_at: '2026-11-29T13:00:00+00:00',
      }),
    ).toBeUndefined();
    expect(confirmationTokenFor({})).toBeUndefined();
  });

  it('recovers neither of two previews that share an expiry', () => {
    stream([previewFrame]);
    stream([{ ...previewFrame, confirmation_token: 'other-token' }]);

    expect(
      confirmationTokenFor({
        confirmation_expires_at: previewFrame.confirmation_expires_at,
      }),
    ).toBeUndefined();
    // A live block still uses its own.
    expect(
      confirmationTokenFor({
        confirmation_token: 'other-token',
        confirmation_expires_at: previewFrame.confirmation_expires_at,
      }),
    ).toBe('other-token');
  });
});
