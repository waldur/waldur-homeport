import { vi } from 'vitest';

const MarkdownEditorMock = ({ input, invalid }: any) => (
  <textarea
    data-testid="markdown-editor"
    aria-invalid={invalid ? true : undefined}
    value={input?.value || ''}
    onChange={(e) => input?.onChange?.(e.target.value)}
  />
);

// The portal's editor and the shared one it wraps, which rich text answers
// load themselves.
vi.mock('@/form/MarkdownEditor', () => ({ default: MarkdownEditorMock }));
vi.mock('waldur-form/src/markdown/MarkdownEditor', () => ({
  default: MarkdownEditorMock,
}));
