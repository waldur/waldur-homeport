import classNames from 'classnames';
import { FC, useMemo } from 'react';

import { parseGuidanceMarkdown } from './sanitize';

/**
 * Guidance or instructions written for whoever fills in a form (a checklist
 * question's user guidance, say), as Markdown: links, bare URLs too, open in
 * a new tab; bold, italic and lists are kept, and so is every line break.
 * HTML in the text is shown as typed, never rendered.
 *
 * Pipeline: markdown → parseGuidanceMarkdown (marked + DOMPurify) →
 * dangerouslySetInnerHTML
 */
export const GuidanceText: FC<{ text: string; className?: string }> = ({
  text,
  className,
}) => {
  const html = useMemo(() => parseGuidanceMarkdown(text), [text]);
  return (
    <div
      className={classNames(
        // Help-text spacing: paragraphs and lists sit close together.
        'rich-text [&_:is(p,ul,ol)]:mb-1 [&>:last-child]:mb-0',
        className,
      )}
      data-testid="guidance-text"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
