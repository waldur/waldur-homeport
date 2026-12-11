import { describe, expect, it } from 'vitest';

import {
  htmlToPlainText,
  markdownToPlainText,
  parseGuidanceMarkdown,
  parseMarkdown,
  parseMarkdownLinksOnly,
  sanitizeHtml,
} from './sanitize';

describe('htmlToPlainText', () => {
  it('returns an empty string for empty input', () => {
    expect(htmlToPlainText('')).toBe('');
  });

  it('keeps plain text as it is', () => {
    expect(htmlToPlainText('Training for SMEs')).toBe('Training for SMEs');
  });

  it('separates paragraphs and list items', () => {
    expect(
      htmlToPlainText(
        '<p>Training activities for:</p><ul><li>Industrial User</li><li>SME User</li></ul>',
      ),
    ).toBe('Training activities for: Industrial User SME User');
  });

  it('separates lines split by a break', () => {
    expect(htmlToPlainText('Industrial User<br>SME User<br/>')).toBe(
      'Industrial User SME User',
    );
  });

  it('keeps inline formatting within a word run', () => {
    expect(htmlToPlainText('<p>Half <strong>day</strong>s</p>')).toBe(
      'Half days',
    );
  });

  it('drops the contents of script and style elements', () => {
    expect(
      htmlToPlainText('<p>Intro</p><script>var x=1</script><style>p{}</style>'),
    ).toBe('Intro');
  });

  it('decodes entities', () => {
    expect(htmlToPlainText('<p>R&amp;D &lt;GPU&gt;</p>')).toBe('R&D <GPU>');
  });
});

describe('markdownToPlainText', () => {
  it('returns an empty string for empty input', () => {
    expect(markdownToPlainText('')).toBe('');
  });

  it('drops emphasis and list markers', () => {
    expect(
      markdownToPlainText(
        '**Description**\n\nExpert consultation.\n\n**This service provides:**\n\n* Assessment\n* Selection',
      ),
    ).toBe(
      'Description Expert consultation. This service provides: Assessment Selection',
    );
  });

  it('still handles HTML descriptions', () => {
    expect(
      markdownToPlainText('<p>Training for:</p><ul><li>SME</li></ul>'),
    ).toBe('Training for: SME');
  });

  it('keeps email addresses and decodes entities', () => {
    expect(markdownToPlainText('Contact info@example.com for R&D')).toBe(
      'Contact info@example.com for R&D',
    );
  });

  it('does not throw on deeply nested markdown', () => {
    expect(typeof markdownToPlainText('>'.repeat(3000) + 'x')).toBe('string');
    expect(typeof markdownToPlainText('> - '.repeat(1000))).toBe('string');
  });
});

describe('parseMarkdown', () => {
  it('does not throw on deeply nested markdown', () => {
    expect(typeof parseMarkdown('>'.repeat(3000) + 'x')).toBe('string');
  });
});

describe('class attributes', () => {
  const overlay =
    '<a href="https://example.com/" class="fixed inset-0 z-[9999]">Sign in</a>';

  it('are removed from sanitized HTML', () => {
    expect(sanitizeHtml(overlay)).toBe(
      '<a href="https://example.com/">Sign in</a>',
    );
  });

  it('are removed from links-only markdown', () => {
    expect(parseMarkdownLinksOnly(overlay)).not.toContain('class');
  });

  it('are removed from code blocks rendered from markdown', () => {
    const html = parseMarkdown('```js\nlet x;\n```');
    expect(html).not.toContain('class');
    expect(html).toContain('<pre><code>let x;');
  });
});

describe('parseGuidanceMarkdown', () => {
  const anchors = (html: string) =>
    Array.from(
      new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a'),
    );

  it('keeps the number a list starts at', () => {
    const html = parseGuidanceMarkdown('1. a\n2. b\n\nNote\n\n3. c');
    expect(html).toContain('<ol start="3">');
    expect(parseGuidanceMarkdown('2024. A year')).toContain(
      '<ol start="2024">',
    );
  });

  it('keeps the line breaks of an indented or fenced code block', () => {
    expect(
      parseGuidanceMarkdown('Example:\n\n    Name: Jane\n    Org: ACME'),
    ).toContain('<pre><code>Name: Jane\nOrg: ACME\n</code></pre>');
    expect(parseGuidanceMarkdown('```\nx\ny\n```')).toContain(
      '<pre><code>x\ny\n</code></pre>',
    );
  });

  it('keeps table headers and the description of an image', () => {
    const html = parseGuidanceMarkdown(
      '| Name | Role |\n|---|---|\n| Jane | PI |\n\n![Logo of ACME](https://example.org/x.png)',
    );
    expect(html).toContain('<th>Name</th>');
    expect(html).toContain('Logo of ACME');
    expect(html).not.toContain('<img');
  });

  it('escapes an address and a title once, as marked does', () => {
    const [link] = anchors(
      parseGuidanceMarkdown(
        '[form](https://example.org/?a=1&amp;b=2 "R&amp;D \\"rules\\" <x>")',
      ),
    );
    expect(link.getAttribute('href')).toBe('https://example.org/?a=1&b=2');
    expect(link.getAttribute('title')).toBe('R&D "rules" <x>');
  });

  it('opens every link but a mail link in a new tab', () => {
    const [web, protocolRelative, mail, relative, pathRelative] = anchors(
      parseGuidanceMarkdown(
        '[w](https://example.org) [p](//cdn.example.org/a) [m](mailto:a@example.org) [r](/docs) [d](docs/x)',
      ),
    );
    expect(web.getAttribute('target')).toBe('_blank');
    expect(web.getAttribute('rel')).toBe('noopener noreferrer');
    expect(protocolRelative.getAttribute('target')).toBe('_blank');
    expect(mail.getAttribute('href')).toBe('mailto:a@example.org');
    expect(mail.hasAttribute('target')).toBe(false);
    expect(relative.getAttribute('href')).toBe('/docs');
    expect(relative.getAttribute('target')).toBe('_blank');
    expect(relative.getAttribute('rel')).toBe('noopener noreferrer');
    expect(pathRelative.getAttribute('href')).toBe('docs/x');
    expect(pathRelative.getAttribute('target')).toBe('_blank');
  });

  it('links www. addresses and email addresses', () => {
    const [www, email] = anchors(
      parseGuidanceMarkdown('Visit www.example.org or write to a@example.org'),
    );
    expect(www.getAttribute('href')).toBe('http://www.example.org');
    expect(email.getAttribute('href')).toBe('mailto:a@example.org');
  });

  it.each([
    ['a reference-style link', '[Click me][r]\n\n[r]: javascript:alert(1)'],
    ['an autolink', '<javascript:alert(1)>'],
    ['an encoded scheme', '[Click me](java%73cript:alert(1))'],
    ['a character reference', '[Click me](javascript&#x3a;alert(1))'],
  ])('gives no link to javascript: through %s', (_, markdown) => {
    expect(anchors(parseGuidanceMarkdown(markdown))).toHaveLength(0);
  });

  it('keeps a link with a lone or malformed percent sign', () => {
    const links = anchors(
      parseGuidanceMarkdown(
        'https://example.org/?pct=50% and [x](https://example.org/%E9)',
      ),
    );
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://example.org/?pct=50%',
      'https://example.org/%E9',
    ]);
  });

  it('formats the rest of the text around an out-of-range character reference', () => {
    const html = parseGuidanceMarkdown(
      '[x](https://example.org/&#x110000;) **bold** [y](&#1114112;)',
    );
    expect(html).toContain('<strong>bold</strong>');
  });

  it('leaves the options parseMarkdown uses as they were', () => {
    parseGuidanceMarkdown('Line one\nLine two https://example.org');
    const html = parseMarkdown('Line one\nLine two [a](https://example.org)');
    expect(html).not.toContain('target');
    expect(html).not.toContain('<br>');
  });
});
