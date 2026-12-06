import { render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ScreenshotEditorDialog } from './ScreenshotEditorDialog';

const renderEditor = (onCancel: () => void, strict: boolean) => {
  const editor = (
    <ScreenshotEditorDialog
      resolve={{
        image: new Blob(['png'], { type: 'image/png' }),
        onDone: vi.fn(),
        onCancel,
      }}
    />
  );
  return render(strict ? <StrictMode>{editor}</StrictMode> : editor);
};

describe('ScreenshotEditorDialog', () => {
  beforeEach(() => {
    // jsdom has no image decoding; the editor's lifecycle is what is tested.
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => new Promise(() => undefined)),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('stays open under StrictMode, which mounts it twice', async () => {
    const onCancel = vi.fn();
    renderEditor(onCancel, true);
    await new Promise((done) => setTimeout(done, 10));
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('goes back to the feedback dialog when closed without Done', async () => {
    const onCancel = vi.fn();
    const { unmount } = renderEditor(onCancel, false);
    unmount();
    await new Promise((done) => setTimeout(done, 10));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
