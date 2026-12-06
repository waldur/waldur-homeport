import { afterEach, describe, expect, it, vi } from 'vitest';

import { formatShortcut, matchesShortcut } from './shortcut';

const onPlatform = (platform: string) =>
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);

describe('formatShortcut', () => {
  afterEach(() => vi.restoreAllMocks());

  it('names the keys with the macOS symbols on a Mac', () => {
    onPlatform('MacIntel');
    expect(formatShortcut({ alt: true, shift: true, key: 'f' })).toBe('⌥⇧F');
    expect(formatShortcut({ mod: true, key: 'K' })).toBe('⌘K');
  });

  it('spells the keys out elsewhere', () => {
    onPlatform('Win32');
    expect(formatShortcut({ alt: true, shift: true, key: 'F' })).toBe(
      'Alt+Shift+F',
    );
    expect(formatShortcut({ mod: true, key: 'K' })).toBe('Ctrl+K');
  });
});

describe('matchesShortcut', () => {
  const press = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init);

  it('reads the key by position, as ⌥ turns F into ƒ on a Mac', () => {
    expect(
      matchesShortcut(
        press({ key: 'ƒ', code: 'KeyF', altKey: true, shiftKey: true }),
        { alt: true, shift: true, key: 'F' },
      ),
    ).toBe(true);
  });

  it('wants exactly the modifiers named', () => {
    expect(
      matchesShortcut(
        press({ code: 'KeyF', altKey: true, shiftKey: true, ctrlKey: true }),
        { alt: true, shift: true, key: 'F' },
      ),
    ).toBe(false);
    expect(
      matchesShortcut(press({ code: 'KeyK', metaKey: true }), {
        mod: true,
        key: 'K',
      }),
    ).toBe(true);
  });
});
