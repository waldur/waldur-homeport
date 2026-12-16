import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  discardedFilesNotice,
  storedAnswerFile,
  usePendingUploads,
  withUploadedFiles,
} from './answerFileUpload';

const stored = (name: string) => ({
  name,
  size: 8,
  mime_type: 'application/pdf',
  stored_file_id: `id-${name}`,
});

describe('storedAnswerFile', () => {
  it('keeps only what names the file, not the limit or discarded files', () => {
    expect(
      storedAnswerFile({
        ...stored('plan.pdf'),
        limit: 1,
        discarded: [{ stored_file_id: 'x', name: 'old.pdf' }],
      } as any),
    ).toEqual(stored('plan.pdf'));
  });
});

describe('withUploadedFiles', () => {
  it('adds uploads to a multiple files answer', () => {
    expect(
      withUploadedFiles([stored('a.pdf')], [stored('b.pdf')], [], true),
    ).toEqual([stored('a.pdf'), stored('b.pdf')]);
  });

  it('drops the entries the backend discarded', () => {
    expect(
      withUploadedFiles(
        [stored('a.pdf'), stored('b.pdf')],
        [stored('c.pdf')],
        [{ stored_file_id: 'id-a.pdf' }],
        true,
      ),
    ).toEqual([stored('b.pdf'), stored('c.pdf')]);
  });

  it('puts a single file in place of the one before', () => {
    expect(
      withUploadedFiles([stored('a.pdf')], [stored('b.pdf')], [], false),
    ).toEqual([stored('b.pdf')]);
  });
});

describe('discardedFilesNotice', () => {
  it('says nothing when nothing was replaced', () => {
    expect(discardedFilesNotice([], 1)).toBeNull();
  });

  it('names the file replaced and the limit', () => {
    expect(discardedFilesNotice([{ name: 'draft.pdf' }], 1)).toBe(
      '1 earlier file (“draft.pdf”) was replaced by this upload: this question keeps at most 1 unsaved file(s).',
    );
  });

  it('counts several', () => {
    expect(
      discardedFilesNotice([{ name: 'a.pdf' }, { name: 'b.pdf' }], 3),
    ).toBe(
      '2 earlier files (“a.pdf”, “b.pdf”) were replaced by this upload: this question keeps at most 3 unsaved file(s).',
    );
  });
});

describe('withUploadedFiles across id formats', () => {
  // An upload returns its id dashed, the files it discards in hex.
  const DASHED = '0a1b2c3d-4e5f-6071-8293-a4b5c6d7e8f9';
  const HEX = '0a1b2c3d4e5f60718293a4b5c6d7e8f9';

  it('takes a file discarded in hex out of an answer holding it dashed', () => {
    const earlier = { ...stored('a.pdf'), stored_file_id: DASHED };
    expect(
      withUploadedFiles(
        [earlier, stored('b.pdf')],
        [stored('c.pdf')],
        [{ stored_file_id: HEX }],
        true,
      ),
    ).toEqual([stored('b.pdf'), stored('c.pdf')]);
  });
});

describe('usePendingUploads', () => {
  it('says an upload is under way until it ends', async () => {
    let finish: (value: any) => void;
    const uploader = () =>
      new Promise<any>((resolve) => {
        finish = resolve;
      });
    const { result } = renderHook(() => usePendingUploads(uploader));
    expect(result.current.uploading).toBe(false);

    let upload: Promise<unknown>;
    act(() => {
      upload = result.current.upload('q', new File(['x'], 'a.pdf'));
    });
    expect(result.current.uploading).toBe(true);

    await act(async () => {
      finish(stored('a.pdf'));
      await upload;
    });
    expect(result.current.uploading).toBe(false);
  });

  it('ends the count when an upload is refused', async () => {
    const uploader = () => Promise.reject(new Error('Too large'));
    const { result } = renderHook(() => usePendingUploads(uploader));
    await act(async () => {
      await expect(
        result.current.upload('q', new File(['x'], 'a.pdf')),
      ).rejects.toThrow('Too large');
    });
    expect(result.current.uploading).toBe(false);
  });

  it('gives no uploader where the form has none', () => {
    const { result } = renderHook(() => usePendingUploads(null));
    expect(result.current.upload).toBeNull();
  });
});
