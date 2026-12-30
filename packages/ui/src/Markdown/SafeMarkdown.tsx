import React from 'react';

import { cn } from '../cn';

import { parseMarkdown, SanitizeOptions } from './sanitize';

/**
 * Renders user-supplied Markdown safely.
 *
 * Pipeline: markdown → marked → DOMPurify (PURIFY_CONFIG) → dangerouslySetInnerHTML
 * See sanitize.ts for the shared config and rationale. Its typography is
 * waldur-design-tokens' rich-text.css, so it reads the same in the portal and
 * the micro-apps.
 *
 * `remoteImages="link"`: for text one person writes for others to read (an
 * answer, say), an image from another site shows as a link to it, so the
 * site cannot tell who opened the text and when. `imageOrigins` lists the
 * origins whose images still show, besides the page's own (the API's).
 */
export const SafeMarkdown: React.FC<
  {
    text: string;
    smallTitles?: boolean;
  } & SanitizeOptions
> = ({ text, smallTitles, remoteImages, imageOrigins }) => {
  // The origins as one key, so a new array each render parses nothing again.
  const origins = imageOrigins?.join(' ');
  const html = React.useMemo(
    () =>
      parseMarkdown(text, {
        remoteImages,
        imageOrigins: origins ? origins.split(' ') : undefined,
      }),
    [text, remoteImages, origins],
  );

  return (
    <div
      className={cn(
        // Tailwind's reset takes a list's bullets and numbers away: the
        // browser's own come back, by nesting level.
        'md-content rich-text [&_:is(ul,ol)]:[list-style:revert]',
        smallTitles && 'md-small-titles',
      )}
      dangerouslySetInnerHTML={{ __html: html }}
      data-testid="safe-markdown"
    />
  );
};
