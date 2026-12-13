import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { GuidanceText } from './GuidanceText';

const renderGuidance = (text: string) => {
  render(<GuidanceText text={text} />);
  return screen.getByTestId('guidance-text');
};

describe('GuidanceText', () => {
  it('opens a Markdown link in a new tab', () => {
    renderGuidance('See [the template](https://example.org/templates).');
    const link = screen.getByRole('link', { name: 'the template' });
    expect(link).toHaveAttribute('href', 'https://example.org/templates');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('links a bare URL, leaving out the full stop after it', () => {
    renderGuidance('Use the template at https://example.org/templates.');
    const link = screen.getByRole('link', {
      name: 'https://example.org/templates',
    });
    expect(link).toHaveAttribute('href', 'https://example.org/templates');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('shows plain text as typed, keeping its line breaks', () => {
    const guidance = renderGuidance(
      'Line one\nLine two with snake_case_name & R&D',
    );
    expect(guidance.innerHTML).toContain(
      'Line one<br>Line two with snake_case_name &amp; R&amp;D',
    );
    // eslint-disable-next-line testing-library/no-node-access
    expect(guidance.querySelector('em')).toBeNull();
  });

  it('keeps bold, italic and lists', () => {
    renderGuidance('**Required** and _optional_\n\n- one\n- two');
    expect(screen.getByText('Required').tagName).toBe('STRONG');
    expect(screen.getByText('optional').tagName).toBe('EM');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('shows HTML as text instead of rendering it', () => {
    const guidance = renderGuidance(
      '<script>alert(1)</script> <img src=x onerror="alert(1)"> <b>bold</b>',
    );
    // eslint-disable-next-line testing-library/no-node-access
    expect(guidance.querySelector('script, img, b')).toBeNull();
    expect(guidance).toHaveTextContent(
      '<script>alert(1)</script> <img src=x onerror="alert(1)"> <b>bold</b>',
    );
  });

  it.each([
    'javascript:alert(1)',
    'java%73cript:alert(1)',
    'javascript&#x3a;alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'ftp://example.org/file',
  ])('leaves a link to %s as its text', (href) => {
    const guidance = renderGuidance(`[Click me](${href})`);
    expect(screen.queryByRole('link')).toBeNull();
    // eslint-disable-next-line testing-library/no-node-access
    expect(guidance.querySelector('a')).toBeNull();
    expect(guidance).toHaveTextContent('Click me');
  });

  it('keeps a mail link and a link to a page of the portal', () => {
    renderGuidance('[Write to us](mailto:help@example.org) or [read](/docs)');
    const mail = screen.getByRole('link', { name: 'Write to us' });
    expect(mail).toHaveAttribute('href', 'mailto:help@example.org');
    expect(mail).not.toHaveAttribute('target');
    const page = screen.getByRole('link', { name: 'read' });
    expect(page).toHaveAttribute('href', '/docs');
    expect(page).toHaveAttribute('target', '_blank');
  });
});
