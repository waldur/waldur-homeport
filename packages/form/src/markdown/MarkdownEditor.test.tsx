import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Every other test gets a textarea for the editor (test/mocks/markdown.tsx):
// this one checks the real one.
vi.unmock('waldur-form/src/markdown/MarkdownEditor');

const { default: MarkdownEditor } = await import('./MarkdownEditor');

// The editable area is the editor's only textbox.
const editable = () => screen.findByRole('textbox');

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
});
