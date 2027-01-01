import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

// Every other test gets a textarea for the editor (test/mocks/markdown.tsx):
// this one checks the real one.
vi.unmock('waldur-form/src/markdown/MarkdownEditor');

const { default: MarkdownEditor } = await import('./MarkdownEditor');

// The editable area is the editor's first textbox: table cells and code blocks
// are textboxes inside it.
const editable = async () => (await screen.findAllByRole('textbox'))[0];

describe('MarkdownEditor', () => {
  it('marks its text invalid, as an invalid Textarea is', async () => {
    const input = { value: 'Some text', onChange: vi.fn() };
    const { rerender } = render(<MarkdownEditor input={input} invalid />);
    expect((await editable()).getAttribute('aria-invalid')).toBe('true');

    rerender(<MarkdownEditor input={input} />);
    await waitFor(async () =>
      expect((await editable()).getAttribute('aria-invalid')).toBe('false'),
    );
  });

  it.each([
    ['headings', '# One\n\n## Two\n\ntext'],
    ['a nested list', '* a\n  * b\n    * c\n* d'],
    ['a list that starts at 3', '3. a\n4. b'],
    ['a table', '| A |  B  |\n| - | :-: |\n| 1 |  2  |'],
    ['a code block', '```js\nlet a = 1;\n```'],
    ['a link', '[x](https://example.com "Title")'],
    ['an image', '![alt](https://example.com/a.png)'],
    ['a line break', 'a\\\nb'],
    ['inline HTML', 'a <u>b</u> <span style="color: red">c</span>'],
  ])('opens %s without changing it', async (_name, value) => {
    const onChange = vi.fn();
    render(<MarkdownEditor input={{ value, onChange }} showImages />);
    await editable();
    // The editor reports what it rewrote on opening in a later tick.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(onChange).not.toHaveBeenCalled();
  });

  // The text may come from another user.
  it.each([
    ['an event handler', '<details open ontoggle="alert(1)">x</details>'],
    ['a script URL in a frame', '<iframe src="javascript:alert(1)"></iframe>'],
    ['a form', '<form action="https://attacker.example/"><b>x</b></form>'],
    ['a hidden field', '<input type="hidden" name="role" value="admin" />'],
    [
      'a button that posts the form elsewhere',
      '<button formaction="https://attacker.example/">x</button>',
    ],
    [
      'a remote background',
      '<span style="background:url(https://attacker.example/)">x</span>',
    ],
    ['an image handler', '<img src="x" onerror="alert(1)" />'],
  ])('does not put %s on the page', async (_name, value) => {
    render(<MarkdownEditor input={{ value, onChange: vi.fn() }} showImages />);
    const area = await editable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      // eslint-disable-next-line testing-library/no-node-access -- None of these has a role to query by.
      area.querySelectorAll(
        'iframe, form, input, button[formaction], [ontoggle], [onerror], [style*="attacker"]',
      ),
    ).toHaveLength(0);
  });

  describe('link dialog', () => {
    const openLink = async (value: string) => {
      const onChange = vi.fn();
      const onSubmit = vi.fn((event) => event.preventDefault());
      render(
        <form onSubmit={onSubmit}>
          <MarkdownEditor input={{ value, onChange }} />
        </form>,
      );
      const user = userEvent.setup();
      await user.click(within(await editable()).getByText('rules'));
      return { user, onChange, onSubmit };
    };

    it('keeps the text and title of a link when its URL changes', async () => {
      const { user, onChange, onSubmit } = await openLink(
        '[rules](https://example.com/a "Title")',
      );
      await user.click(
        await screen.findByRole('button', { name: 'Edit link' }),
      );
      const url = await screen.findByRole('textbox', { name: 'URL' });
      await user.clear(url);
      await user.type(url, 'https://example.com/b{Enter}');
      await waitFor(() =>
        expect(onChange.mock.lastCall?.[0]).toBe(
          '[rules](https://example.com/b "Title")',
        ),
      );
      expect(onSubmit).not.toHaveBeenCalled();
    });

    // The text may come from another user.
    it.each(['javascript:alert(1)', 'data:text/html,x', 'vbscript:x'])(
      'does not link its preview to %s',
      async (url) => {
        await openLink(`[rules](${url})`);
        await screen.findByRole('button', { name: 'Edit link' });
        for (const link of screen.getAllByRole('link')) {
          expect(link.getAttribute('href')).toBe('about:blank');
        }
      },
    );
  });
});
