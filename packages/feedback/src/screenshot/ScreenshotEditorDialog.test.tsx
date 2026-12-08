import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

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

  it('types text inside a highlight, but moves the highlight by its edge', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() =>
        Promise.resolve({ width: 1000, height: 600, close: vi.fn() }),
      ),
    );
    // Drawing is not under test: every canvas call does nothing.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      new Proxy({} as any, {
        get: (_, key) =>
          key === 'measureText' ? () => ({ width: 50 }) : () => undefined,
        set: () => true,
      }),
    );
    vi.spyOn(
      HTMLCanvasElement.prototype,
      'getBoundingClientRect',
    ).mockReturnValue({ left: 0, top: 0, width: 1000, height: 600 } as DOMRect);
    HTMLCanvasElement.prototype.setPointerCapture = vi.fn();
    renderEditor(vi.fn(), false);
    const text = await screen.findByRole('button', { name: 'Text' });
    const canvas = screen.getByTestId('screenshot-editor-canvas');
    const at = (clientX: number, clientY: number) => ({
      target: canvas,
      coords: { clientX, clientY },
    });

    await userEvent.click(screen.getByRole('button', { name: 'Highlight' }));
    await userEvent.pointer([
      { keys: '[MouseLeft>]', ...at(100, 100) },
      at(700, 500),
      { keys: '[/MouseLeft]', ...at(700, 500) },
    ]);

    await userEvent.click(text);
    await userEvent.pointer({ keys: '[MouseLeft]', ...at(100, 250) });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.pointer({ keys: '[MouseLeft]', ...at(400, 300) });
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });
});
