/**
 * Characters that change how text reads without being seen: bidirectional
 * overrides and isolates (the "Trojan Source" trick, which can make a script
 * look like it does something other than what runs), zero-width and other
 * invisible format characters, and control characters other than tab, line
 * feed and the carriage return of a CRLF.
 *
 * Line breaks that YAML 1.1 (cloud-init's #cloud-config parser) honours but a
 * browser does not show as one count too: a lone carriage return, NEL, and
 * the line and paragraph separators. `# note\rruncmd: [...]` reads as one
 * comment line on screen but parses as a top-level `runcmd`.
 */
// Code point ranges, built into the pattern at runtime: written as a regex
// literal, the formatter would turn the escapes into the invisible characters
// themselves.
const INVISIBLE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x0000, 0x0008],
  [0x000b, 0x000c],
  [0x000e, 0x001f],
  [0x007f, 0x009f],
  [0x00ad, 0x00ad],
  [0x034f, 0x034f],
  [0x061c, 0x061c],
  [0x115f, 0x1160],
  [0x17b4, 0x17b5],
  [0x180e, 0x180e],
  [0x200b, 0x200f],
  [0x2028, 0x202e],
  [0x2060, 0x206f],
  [0x3164, 0x3164],
  [0xfe00, 0xfe0f],
  [0xfeff, 0xfeff],
  [0xffa0, 0xffa0],
  [0xfff9, 0xfffb],
  [0x1d173, 0x1d17a],
  [0xe0000, 0xe007f],
  [0xe0100, 0xe01ef],
];

// Line breaks to YAML 1.1 that a browser shows as a space or not at all.
const YAML_LINE_BREAKS = new Set([0x000d, 0x0085, 0x2028, 0x2029]);

const hex = (codePoint: number) => `\\u{${codePoint.toString(16)}}`;

// A carriage return only on its own: the CR of a CRLF is an ordinary line end.
const INVISIBLE = new RegExp(
  `[${INVISIBLE_RANGES.map(([from, to]) => `${hex(from)}-${hex(to)}`).join('')}]|\\r(?!\\n)`,
  'gu',
);

// A YAML line break also breaks the line on screen, so the text reads the
// way the parser sees it.
const marker = (char: string) => {
  const codePoint = char.codePointAt(0)!;
  const label = `⟨U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}⟩`;
  return YAML_LINE_BREAKS.has(codePoint) ? `${label}\n` : label;
};

/**
 * Replaces every invisible or direction-changing character with a visible
 * ⟨U+XXXX⟩ marker, and says whether there was any.
 */
export const revealInvisible = (
  text: string,
): { text: string; found: boolean } => {
  let found = false;
  const revealed = text.replace(INVISIBLE, (char) => {
    found = true;
    return marker(char);
  });
  return { text: revealed, found };
};

/**
 * `revealInvisible` for a value that may be missing. A stored block carries
 * unset fields as null; those come back as undefined, so nothing renders.
 */
export const revealed = (
  text: string | null | undefined,
): string | undefined => (text ? revealInvisible(text).text : undefined);
