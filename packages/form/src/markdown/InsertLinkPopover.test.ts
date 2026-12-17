import { describe, expect, it } from 'vitest';

import { safeLinkHref } from './InsertLinkPopover';

describe('safeLinkHref', () => {
  it.each([
    'https://example.com',
    'http://example.com/a?b=c',
    'mailto:a@example.com',
    '/proposals/',
    '#section',
  ])('links to %s', (url) => {
    expect(safeLinkHref(url)).toBe(url);
  });

  it.each([
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
  ])('does not link to %s', (url) => {
    expect(safeLinkHref(url)).toBeUndefined();
  });
});
