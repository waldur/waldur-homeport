/**
 * markdown-to-jsx options for text a language model wrote.
 *
 * A model's output is steered by whatever lands in its context: the user's
 * message, tool results built from other people's data, chat history. A
 * prompt injection there can make it write markup, so its output is treated
 * like a chat message from a stranger:
 *
 * - Raw HTML is shown as text, never turned into elements (no forms, iframes,
 *   event handlers or imitation Waldur UI).
 * - Images are never loaded: an image URL is fetched the moment it renders,
 *   which leaks whatever the URL carries without a click. Each becomes a link
 *   labelled with its alt text instead.
 * - A link that leaves Waldur shows where it goes after its text: the host
 *   of another site, or the whole address of a mailto: or app link.
 */
import { MarkdownToJSX } from 'markdown-to-jsx/react';
import {
  AnchorHTMLAttributes,
  createContext,
  FC,
  ImgHTMLAttributes,
  useContext,
} from 'react';

const DATA_URL_PREFIX_LENGTH = 30;

// A data: URL carries its content, not a destination: its start (the media
// type) says what it is, the rest is payload nobody can read.
const shortenDataUrl = (href: string) =>
  /^data:/i.test(href) && href.length > DATA_URL_PREFIX_LENGTH
    ? `${href.slice(0, DATA_URL_PREFIX_LENGTH)}…`
    : href;

/**
 * Where `href` leads, when that is not this page's origin: the host of an
 * http(s) link to another site, or the whole address of any other scheme
 * (mailto:, tel:, an app's own protocol), which a browser hands to another
 * program. Never cut short, since the end of an address (a mail domain, a
 * share) is where it goes; only a data: URL's payload is left out.
 * Undefined for same-origin and relative links.
 */
export const externalTarget = (
  href: string | undefined,
  origin = window.location.origin,
): string | undefined => {
  if (!href) return undefined;
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return undefined;
  }
  if (url.origin === origin) return undefined;
  if (url.protocol === 'http:' || url.protocol === 'https:') return url.host;
  return shortenDataUrl(url.href);
};

// Set inside a link, where an image may not become a second, nested link.
const InsideLink = createContext(false);

const UntrustedLink: FC<AnchorHTMLAttributes<HTMLAnchorElement>> = ({
  href,
  children,
  ...props
}) => {
  const target = externalTarget(href);
  return (
    <>
      <a {...props} href={href} target="_blank" rel="noopener noreferrer">
        <InsideLink.Provider value={true}>{children}</InsideLink.Provider>
      </a>
      {target ? (
        <span className="text-tertiary break-all"> ({target})</span>
      ) : null}
    </>
  );
};

const ImageAsLink: FC<ImgHTMLAttributes<HTMLImageElement>> = ({
  src,
  alt,
  title,
}) => {
  const insideLink = useContext(InsideLink);
  const label = alt || (src && shortenDataUrl(src));
  // No src: markdown-to-jsx dropped an unsafe URL (javascript:, vbscript:,
  // non-image data:). Inside a link the image is only that link's label.
  if (!src || insideLink) return label ? <>{label}</> : null;
  return (
    <UntrustedLink href={src} title={title}>
      {label}
    </UntrustedLink>
  );
};

export const UNTRUSTED_MARKDOWN_OPTIONS = {
  disableParsingRawHTML: true,
  overrides: {
    a: UntrustedLink,
    img: ImageAsLink,
  },
} satisfies MarkdownToJSX.Options;
