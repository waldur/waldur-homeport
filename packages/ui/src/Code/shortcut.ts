/** A keyboard shortcut: modifiers plus a letter or digit key. */
export interface Shortcut {
  /** ⌘ on macOS, Ctrl elsewhere. */
  mod?: boolean;
  /** ⌥ (Option) on macOS, Alt elsewhere. */
  alt?: boolean;
  shift?: boolean;
  /** The key as printed on it, e.g. 'K' or 'F'. */
  key: string;
}

export const isMacPlatform = () => {
  if (typeof navigator === 'undefined') return false;
  const platform =
    (navigator as any).userAgentData?.platform || navigator.platform || '';
  return /Mac|iPhone|iPad|iPod/i.test(platform);
};

/**
 * The shortcut as the user's keyboard names it: ⌥⇧F on macOS, Alt+Shift+F
 * elsewhere.
 */
export const formatShortcut = ({ mod, alt, shift, key }: Shortcut) => {
  const upper = key.toUpperCase();
  if (isMacPlatform()) {
    return `${alt ? '⌥' : ''}${shift ? '⇧' : ''}${mod ? '⌘' : ''}${upper}`;
  }
  return [mod && 'Ctrl', alt && 'Alt', shift && 'Shift', upper]
    .filter(Boolean)
    .join('+');
};

/**
 * Whether a key press is the shortcut. The key is read by its position
 * (`code`), since ⌥ on macOS turns F into ƒ.
 */
export const matchesShortcut = (event: KeyboardEvent, shortcut: Shortcut) =>
  Boolean(shortcut.mod) === (event.metaKey || event.ctrlKey) &&
  Boolean(shortcut.alt) === event.altKey &&
  Boolean(shortcut.shift) === event.shiftKey &&
  event.code === `Key${shortcut.key.toUpperCase()}`;
