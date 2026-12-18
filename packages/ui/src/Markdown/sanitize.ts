/**
 * Shared HTML sanitisation helpers.
 *
 * All user-supplied content that eventually ends up in the DOM via
 * `dangerouslySetInnerHTML` MUST be processed through one of the
 * functions in this module.
 *
 * Rule of thumb:
 *  - Raw HTML from the server               → sanitizeHtml()
 *  - Markdown from the server               → parseMarkdown() / parseMarkdownInline()
 *  - Markdown, links only (announcement bar) → parseMarkdownLinksOnly()
 *  - Form guidance (Markdown, HTML escaped) → parseGuidanceMarkdown()
 *  - Strip all tags, keep text              → stripHtml()
 *  - HTML as one line of display text      → htmlToPlainText()
 *  - Markdown as one line of display text  → markdownToPlainText()
 */

import DOMPurify, { type Config as DOMPurifyConfig } from 'dompurify';
import { Marked, marked, Renderer } from 'marked';

/** HTML tags that are safe to render in user-authored content. */
const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'em',
  'b',
  'i',
  'del',
  's',
  'sup',
  'sub',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'a',
  'code',
  'pre',
  'blockquote',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'img',
];

/**
 * Allowed attributes.
 * - `data-*` excluded to prevent framework attribute hijacking.
 * - Event handlers (`onclick`, etc.) are blocked by DOMPurify by default.
 * - `class` excluded: the app's utility classes would let authored content
 *   restyle itself, e.g. a link positioned over the whole page.
 */
const ALLOWED_ATTR = ['href', 'src', 'title', 'alt', 'download'];

/**
 * Only allow safe URL schemes.
 * Blocks `javascript:`, `data:`, `vbscript:`, and any other arbitrary scheme.
 */
const ALLOWED_URI_REGEXP =
  /^(?:(?:https?|mailto|ftp):|[^a-zA-Z]|[a-zA-Z][^:]*$)/i;

const PURIFY_CONFIG: DOMPurifyConfig = {
  ALLOWED_TAGS,
  ALLOWED_ATTR,
  ALLOW_DATA_ATTR: false,
  ALLOWED_URI_REGEXP,
};

export interface SanitizeOptions {
  /**
   * `link`: an image from another site shows as a link to it, so that
   * opening the text does not tell that site who read it, and when. Use it
   * for text one person writes for others to read, such as answers that
   * reviewers or providers read. Defaults to `show`.
   */
  remoteImages?: 'show' | 'link';
  /**
   * With `link`, the origins whose images still show, besides the page's
   * own: the API's, say. A URL is read as its origin.
   */
  imageOrigins?: readonly string[];
}

/** An image given inline, as a `data:` URI. */
const DATA_URI = /^\s*data:/i;

/** The URL's origin, read against the page; undefined if it is none. */
const originOf = (url: string): string | undefined => {
  try {
    const { origin } = new URL(url, window.location.href);
    return origin === 'null' ? undefined : origin;
  } catch {
    return undefined;
  }
};

/**
 * Each image of the sanitized HTML from an origin other than the page's or
 * one of `imageOrigins` becomes a link to it, with its description as the
 * text, or its address when it has none; inside a link, which cannot hold
 * another, it becomes its description alone. The HTML is parsed into a
 * template, whose content is inert, so no image loads while it is read.
 */
const linkRemoteImages = (
  html: string,
  imageOrigins: readonly string[] = [],
): string => {
  if (!/<img/i.test(html)) {
    return html;
  }
  const allowed = new Set([window.location.origin]);
  imageOrigins.forEach((url) => {
    const origin = originOf(url);
    if (origin) allowed.add(origin);
  });
  const template = document.createElement('template');
  template.innerHTML = html;
  const doc = template.content.ownerDocument;
  template.content.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') ?? '';
    // Inline data (DOMPurify keeps it on an image) is fetched from nowhere.
    if (DATA_URI.test(src)) {
      return;
    }
    const origin = src.trim() ? originOf(src) : undefined;
    if (origin && allowed.has(origin)) {
      return;
    }
    const description = img.getAttribute('alt') || img.getAttribute('title');
    if (!origin) {
      // No address to link to: the description, if any.
      img.replaceWith(doc.createTextNode(description ?? ''));
      return;
    }
    const text = description || src;
    if (img.closest('a')) {
      img.replaceWith(doc.createTextNode(text));
      return;
    }
    const link = doc.createElement('a');
    link.setAttribute('href', src);
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    link.textContent = text;
    img.replaceWith(link);
  });
  return template.innerHTML;
};

/**
 * Sanitize an HTML string against the shared allowlist.
 * Use when the input is already HTML (e.g. from a rich-text API field).
 *
 * Pipeline: raw HTML → DOMPurify → safe HTML string (→ remote images as
 * links, with `remoteImages: 'link'`)
 */
export const sanitizeHtml = (
  html: string,
  options: SanitizeOptions = {},
): string => {
  const safe = DOMPurify.sanitize(html, PURIFY_CONFIG);
  return options.remoteImages === 'link'
    ? linkRemoteImages(safe, options.imageOrigins)
    : safe;
};

/**
 * Convert a Markdown string to safe HTML.
 * Use for block-level content (paragraphs, headings, lists, etc.).
 *
 * Pipeline: markdown → marked (HTML string) → DOMPurify → safe HTML string
 *
 * DOMPurify intentionally runs *after* marked so that it inspects the
 * final HTML structure, including any URLs that the markdown→HTML step
 * may have introduced.
 */
export const parseMarkdown = (
  markdown: string,
  options?: SanitizeOptions,
): string => {
  try {
    return sanitizeHtml(
      marked.parse(markdown, { async: false }) as string,
      options,
    );
  } catch {
    // marked recurses per nesting level and overflows the stack on input such
    // as thousands of `>`. Show the text unformatted instead of crashing.
    return sanitizeHtml(markdown, options);
  }
};

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Web and mail links, and relative paths; no other scheme. */
const GUIDANCE_URI_REGEXP = /^(?:(?:https?|mailto):|[^a-z]|[a-z][^:]*$)/i;

/** A mail link, the one kind that does not open in a new tab. */
const MAILTO = /^mailto:/i;

/** A character reference's code point, or U+FFFD if there is none such. */
const fromCodePoint = (code: number): string =>
  Number.isInteger(code) && code >= 0 && code <= 0x10ffff
    ? String.fromCodePoint(code)
    : '\uFFFD';

/**
 * A guidance link's address as its author may have disguised it: with
 * percent-encoding, character references (`javascript&#x3a;`) or spaces and
 * control characters in the scheme.
 */
const normalizeHref = (href: string): string => {
  let decoded: string;
  try {
    decoded = decodeURIComponent(href);
  } catch {
    // A lone or malformed `%` (`?pct=50%`): check the address as written.
    decoded = href;
  }
  return (
    decoded
      .replace(/&#x([\da-f]+);?/gi, (_, hex) =>
        fromCodePoint(parseInt(hex, 16)),
      )
      .replace(/&#(\d+);?/g, (_, dec) => fromCodePoint(Number(dec)))
      .replace(/&colon;?/gi, ':')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0020]/g, '')
  );
};

/**
 * Markdown for form guidance: GitHub-flavoured, so bare URLs become links,
 * and every line break kept. Raw HTML is escaped (shown as typed); a link
 * to any address but a web page, a mail address or a relative path is left
 * as its text. Every link but a mail link opens in a new tab: guidance sits
 * beside a form whose answers may not be saved yet. A private
 * instance, so `marked`'s global options stay as parseMarkdown expects them.
 */
const guidanceMarked = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    // Inline tags and whole HTML blocks alike: shown as typed, with the
    // block's own line breaks kept.
    html({ text }) {
      return escapeHtml(text.replace(/\n+$/, '')).replace(/\r?\n/g, '<br>');
    },
    link(token) {
      const href = normalizeHref(token.href);
      if (!GUIDANCE_URI_REGEXP.test(href)) {
        return this.parser.parseInline(token.tokens);
      }
      // marked's own link, which encodes the address and title as it should.
      const html = Renderer.prototype.link.call(this, token);
      return MAILTO.test(href)
        ? html
        : html.replace(/^<a /, '<a target="_blank" rel="noopener noreferrer" ');
    },
    // No images in guidance: an image shows as its description.
    image({ text }) {
      return escapeHtml(text);
    },
  },
});

/**
 * Guidance needs no headings: a heading keeps its text, as a line of its
 * own. Images were turned into their descriptions above.
 */
const GUIDANCE_PURIFY_CONFIG: DOMPurifyConfig = {
  ALLOWED_TAGS: [
    'p',
    'br',
    'strong',
    'em',
    'b',
    'i',
    'del',
    'ul',
    'ol',
    'li',
    'a',
    'code',
    'pre',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
  ],
  // `start`: a list may begin at any number (`3. c`, `2024. A year`).
  ALLOWED_ATTR: ['href', 'title', 'target', 'rel', 'start'],
  ALLOW_DATA_ATTR: false,
  ALLOWED_URI_REGEXP: GUIDANCE_URI_REGEXP,
};

/**
 * Convert the guidance or instructions written for a form (checklist
 * question guidance, say) to safe HTML: links, bold, italic and lists, with
 * line breaks kept and any HTML in the text escaped rather than rendered.
 *
 * Pipeline: markdown → marked (GFM, breaks, HTML escaped) → DOMPurify
 * (guidance allowlist) → safe HTML string
 */
export const parseGuidanceMarkdown = (markdown: string): string => {
  try {
    return DOMPurify.sanitize(
      guidanceMarked.parse(markdown, { async: false }) as string,
      GUIDANCE_PURIFY_CONFIG,
    );
  } catch {
    // See parseMarkdown: deeply nested input overflows marked's stack.
    return escapeHtml(markdown).replace(/\r?\n/g, '<br>');
  }
};

/**
 * Shared configuration for stripping all formatting except links.
 */
const LINKS_ONLY_PURIFY_CONFIG: DOMPurifyConfig = {
  ...PURIFY_CONFIG,
  ALLOWED_TAGS: ['a'],
};

/**
 * Convert a Markdown string to safe HTML, preserving ONLY links.
 * All other formatting (bold, italic, headers, etc.) is stripped.
 *
 * Pipeline: markdown → marked.parseInline → DOMPurify (links-only) → safe HTML string
 */
export const parseMarkdownLinksOnly = (markdown: string): string =>
  DOMPurify.sanitize(
    marked.parseInline(markdown, { async: false }) as string,
    LINKS_ONLY_PURIFY_CONFIG,
  );

/**
 * Strips all HTML tags from a string, preserving only the text content.
 *
 * Pipeline: raw HTML → DOMPurify (text-only) → plain text string
 */
export const stripHtml = (html: string): string =>
  DOMPurify.sanitize(html, { ALLOWED_TAGS: ['#text'] });

const BLOCK_TAG =
  /<\/?(?:p|div|br|li|ul|ol|h[1-6]|tr|td|th|blockquote|pre)\b[^>]*>/gi;

/**
 * Turns an HTML fragment into a single line of plain text for rendering as a
 * React text node, such as a card preview. Block boundaries become spaces so
 * neighbouring paragraphs and list items do not run together, and entities are
 * decoded. DOMParser does not run scripts or load resources.
 */
export const htmlToPlainText = (html: string): string => {
  if (!html) {
    return '';
  }
  const doc = new DOMParser().parseFromString(
    html.replace(BLOCK_TAG, ' $&'),
    'text/html',
  );
  doc.body
    .querySelectorAll('script, style, template, noscript')
    .forEach((node) => node.remove());
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
};

/**
 * Turns Markdown (which may also contain raw HTML) into a single line of plain
 * text, so previews show the same words as the rendered Markdown without
 * syntax such as `**` or `*` list markers.
 */
export const markdownToPlainText = (markdown: string): string => {
  if (!markdown) {
    return '';
  }
  try {
    return htmlToPlainText(marked.parse(markdown, { async: false }) as string);
  } catch {
    // See parseMarkdown: deeply nested input overflows marked's stack.
    return htmlToPlainText(markdown);
  }
};
