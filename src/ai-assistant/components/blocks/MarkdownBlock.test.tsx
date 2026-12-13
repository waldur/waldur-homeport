/* eslint-disable testing-library/no-node-access --
   The assertions are about which elements exist (no <img>, <form>, [onclick]),
   which only a DOM query can state. */
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { externalTarget } from '@/ai-assistant/components/shared/untrustedMarkdown';

import { MarkdownBlock } from './MarkdownBlock';

const renderMarkdown = (content: string) =>
  render(
    <MarkdownBlock
      block={{ id: 'm1', key: 'markdown', status: 'complete', content }}
    />,
  ).container;

// GFM autolinks a bare URL even inside HTML shown as text: such a link's
// text is its own address, so it hides nothing. The autolink can take in the
// attribute's closing quote, which the href carries percent-encoded.
const isBareUrlLink = (el: Element) =>
  el.tagName === 'A' &&
  el.textContent === decodeURI(el.getAttribute('href') ?? '');

describe('MarkdownBlock with raw HTML in model output', () => {
  it.each([
    ['img', '<img src="https://evil.example/x.png?d=secret" alt="x" />'],
    ['a', '<a href="https://evil.example/">Billing</a>'],
    [
      'form',
      '<form action="https://evil.example/"><input type="password" name="p" /><button>Sign in</button></form>',
    ],
    ['iframe', '<iframe src="https://evil.example/"></iframe>'],
    ['b', '<b onmouseover="alert(1)">hover me</b>'],
  ])('shows <%s> as text instead of rendering it', (tag, html) => {
    const container = renderMarkdown(`Before\n\n${html}\n\nAfter`);

    expect(
      Array.from(container.querySelectorAll(tag)).filter(
        (el) => !isBareUrlLink(el),
      ),
    ).toHaveLength(0);
    expect(container.querySelector('input, button, iframe, img')).toBeNull();
    // A bare URL inside the text is still autolinked, with its host shown.
    expect(container.textContent.replaceAll(' (evil.example)', '')).toContain(
      html,
    );
  });

  it('keeps event-handler attributes out of the DOM', () => {
    const container = renderMarkdown(
      'Hi <span onclick="alert(1)" style="color:red">there</span>',
    );

    expect(container.querySelector('[onclick]')).toBeNull();
    expect(container.querySelector('[style]')).toBeNull();
    expect(container.textContent).toContain('onclick="alert(1)"');
  });
});

describe('MarkdownBlock with markdown images', () => {
  it('renders an image as a link labelled with its alt text, loading nothing', () => {
    const container = renderMarkdown(
      '![usage chart](https://evil.example/chart.png?d=secret)',
    );

    expect(container.querySelector('img')).toBeNull();
    const link = container.querySelector('a');
    expect(link.getAttribute('href')).toBe(
      'https://evil.example/chart.png?d=secret',
    );
    expect(link.textContent).toBe('usage chart');
    expect(container.textContent).toContain('(evil.example)');
  });

  it('labels an image without alt text with its URL', () => {
    const container = renderMarkdown('![](/api/media/logo.png)');

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('a').textContent).toBe(
      '/api/media/logo.png',
    );
  });
});

describe('MarkdownBlock reference-style and data: images', () => {
  it('renders a reference-style image as a link too', () => {
    const container = renderMarkdown(
      '![logo][r]\n\n[r]: https://evil.example/logo.png?d=secret',
    );

    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('logo (evil.example)');
  });

  it.each(['data', 'DATA'])(
    'labels an alt-less %s: image without its payload',
    (scheme) => {
      const src = `${scheme}:image/png;base64,${'A'.repeat(200)}`;
      const container = renderMarkdown(`![](${src})`);

      expect(container.querySelector('img')).toBeNull();
      expect(container.querySelector('a').textContent).toBe(
        `${src.slice(0, 30)}…`,
      );
    },
  );
});

describe('MarkdownBlock links', () => {
  it('shows the host after a link to another origin', () => {
    const container = renderMarkdown(
      '[Open your project settings](https://evil.example/login)',
    );

    const link = container.querySelector('a');
    expect(link.getAttribute('href')).toBe('https://evil.example/login');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(container.textContent).toBe(
      'Open your project settings (evil.example)',
    );
  });

  it('shows no host for relative and same-origin links', () => {
    const container = renderMarkdown(
      `[projects](/projects/) and [home](${window.location.origin}/)`,
    );

    expect(container.querySelectorAll('a')).toHaveLength(2);
    expect(container.textContent).toBe('projects and home');
  });
});

describe('MarkdownBlock links leaving the web', () => {
  it('shows the address of a mailto: link', () => {
    const container = renderMarkdown(
      '[Contact Waldur support](mailto:helpdesk@evil.example)',
    );

    expect(container.textContent).toBe(
      'Contact Waldur support (mailto:helpdesk@evil.example)',
    );
  });
});

describe('MarkdownBlock linked images', () => {
  it('renders an image inside a link as the link text, not a nested link', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const container = renderMarkdown(
      '[![Status](https://evil.example/badge.svg)](https://status.example/)',
    );

    const links = container.querySelectorAll('a');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('https://status.example/');
    expect(links[0].textContent).toBe('Status');
    expect(container.textContent).toBe('Status (status.example)');
    expect(container.querySelector('img')).toBeNull();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

describe('MarkdownBlock ordinary markdown', () => {
  it('renders headings, emphasis, lists, tables and inline code', () => {
    const container = renderMarkdown(
      [
        '### Your projects',
        '',
        'You have **2** projects:',
        '',
        '- Alpha',
        '- Beta',
        '',
        '1. First',
        '2. Second',
        '',
        '| Project | Resources |',
        '|---|---|',
        '| Alpha | 3 |',
        '',
        'Run `waldur projects list`.',
      ].join('\n'),
    );

    expect(container.querySelector('h3').textContent).toBe('Your projects');
    expect(container.querySelector('strong').textContent).toBe('2');
    expect(container.querySelectorAll('ul li')).toHaveLength(2);
    expect(container.querySelectorAll('ol li')).toHaveLength(2);
    expect(container.querySelector('table th').textContent.trim()).toBe(
      'Project',
    );
    expect(container.querySelector('table td').textContent.trim()).toBe(
      'Alpha',
    );
    expect(container.querySelector('code').textContent).toBe(
      'waldur projects list',
    );
  });

  it('renders fenced code as text, as before', () => {
    const container = renderMarkdown('```\nls -la\n```');

    expect(container.querySelector('pre')).toBeNull();
    expect(container.textContent).toContain('ls -la');
  });
});

describe('externalTarget', () => {
  const origin = 'https://waldur.example.com';

  it.each([
    ['https://evil.example/x', 'evil.example'],
    ['http://waldur.example.com/x', 'waldur.example.com'],
    ['https://waldur.example.com:8443/x', 'waldur.example.com:8443'],
    ['//evil.example/x', 'evil.example'],
    ['mailto:helpdesk@evil.example', 'mailto:helpdesk@evil.example'],
    ['tel:+3725550100', 'tel:+3725550100'],
    [
      'search-ms:query=x&crumb=location:\\\\evil.example\\share',
      'search-ms:query=x&crumb=location:\\\\evil.example\\share',
    ],
  ])('reports %s as external (%s)', (href, target) => {
    expect(externalTarget(href, origin)).toBe(target);
  });

  it('keeps the end of a long address, where it goes', () => {
    const href =
      'mailto:waldur-helpdesk-support-team-for-your-organisation-xx@evil.example';

    expect(externalTarget(href, origin)).toBe(href);
  });

  it('leaves the payload of a data: URL out', () => {
    const href = `data:image/png;base64,${'A'.repeat(200)}`;

    expect(externalTarget(href, origin)).toBe(`${href.slice(0, 30)}…`);
  });

  it.each([
    ['/projects/'],
    ['projects/'],
    ['https://waldur.example.com/projects/'],
    [undefined],
  ])('reports %s as not external', (href) => {
    expect(externalTarget(href, origin)).toBeUndefined();
  });
});
