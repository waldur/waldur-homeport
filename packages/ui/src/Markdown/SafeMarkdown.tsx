import React from 'react';

import { cn } from '../cn';

import { parseMarkdown } from './sanitize';

/**
 * Renders user-supplied Markdown safely.
 *
 * Pipeline: markdown → marked → DOMPurify (PURIFY_CONFIG) → dangerouslySetInnerHTML
 * See sanitize.ts for the shared config and rationale. Its typography is
 * waldur-design-tokens' rich-text.css, so it reads the same in the portal and
 * the micro-apps.
 */
export const SafeMarkdown: React.FC<{ text: string; smallTitles?: boolean }> = (
  props,
) => {
  const html = React.useMemo(() => parseMarkdown(props.text), [props.text]);

  return (
    <div
      className={cn(
        'md-content rich-text',
        props.smallTitles && 'md-small-titles',
      )}
      dangerouslySetInnerHTML={{ __html: html }}
      data-testid="safe-markdown"
    />
  );
};
