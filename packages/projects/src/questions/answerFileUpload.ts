import { createContext, useCallback, useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import type {
  AnswerFileUploadResponse,
  DiscardedAnswerFile,
} from 'waldur-js-client';

/**
 * Sends one file picked for a file question to the checklist's own upload
 * action, which stores it and returns its entry. Rejects with an Error whose
 * message is the reason to show under the question, as the user should read
 * it (the backend's refusal, or why the file could not be sent).
 */
export type AnswerFileUploader = (
  questionUuid: string,
  file: File,
) => Promise<AnswerFileUploadResponse>;

/**
 * The upload of the checklist a form answers, for every file question under
 * it. Without one a picked file is held in the answer, base64 encoded, and
 * sent with the answers.
 */
export const AnswerFileUploadContext = createContext<AnswerFileUploader | null>(
  null,
);

/** A file the backend stores, as an answer names it. */
export interface StoredAnswerFile {
  name: string;
  size: number;
  mime_type: string;
  stored_file_id: string;
}

/** The entry an answer holds for an upload: only what names the file. The
 * upload's limit and discarded files are not part of the answer. */
export const storedAnswerFile = ({
  name,
  size,
  mime_type,
  stored_file_id,
}: StoredAnswerFile): StoredAnswerFile => ({
  name,
  size,
  mime_type,
  stored_file_id,
});

/**
 * A stored file's id as ids are compared by. The backend writes one either
 * way: an upload returns it dashed, the files it discards in hex.
 */
export const fileIdKey = (id: unknown): string | undefined =>
  typeof id === 'string' && id ? id.replace(/-/g, '').toLowerCase() : undefined;

const storedFileId = (entry: unknown) =>
  fileIdKey((entry as { stored_file_id?: unknown })?.stored_file_id);

/**
 * A file answer's entries once `uploaded` are stored: added to a multiple
 * files answer, or in place of a single file's. An entry the backend
 * `discarded` for a newer upload leaves the answer: the answers would be
 * refused with it.
 */
export const withUploadedFiles = <T>(
  current: T[],
  uploaded: StoredAnswerFile[],
  discarded: ReadonlyArray<Pick<DiscardedAnswerFile, 'stored_file_id'>>,
  isMultiple: boolean,
): Array<T | StoredAnswerFile> => {
  const gone = new Set(discarded.map((file) => fileIdKey(file.stored_file_id)));
  const kept = current.filter((entry) => {
    const id = storedFileId(entry);
    return !id || !gone.has(id);
  });
  return isMultiple ? [...kept, ...uploaded] : uploaded.slice(-1);
};

/**
 * What the user is told when an upload pushed earlier unsaved uploads of the
 * question out: how many, and that the question keeps only `limit` files
 * not yet saved.
 */
export const discardedFilesNotice = (
  discarded: ReadonlyArray<Pick<DiscardedAnswerFile, 'name'>>,
  limit: number | null | undefined,
): string | null => {
  if (!discarded.length) return null;
  const names = discarded.map(({ name }) => `“${name}”`).join(', ');
  const kept = limit ?? discarded.length;
  return discarded.length === 1
    ? translate(
        '1 earlier file ({files}) was replaced by this upload: this question keeps at most {limit} unsaved file(s).',
        { files: names, limit: kept },
      )
    : translate(
        '{count} earlier files ({files}) were replaced by this upload: this question keeps at most {limit} unsaved file(s).',
        { count: discarded.length, files: names, limit: kept },
      );
};

/** Why a form's save waits: an upload is still on its way. */
export const uploadingFilesReason = () =>
  translate('Wait until the files finish uploading.');

/**
 * `uploader`, counting the uploads under way: a save made before a picked
 * file is stored would leave the file out of the answers, so a form holds
 * its save while `uploading` is true.
 */
export const usePendingUploads = (
  uploader: AnswerFileUploader | null | undefined,
): { upload: AnswerFileUploader | null; uploading: boolean } => {
  const [pending, setPending] = useState(0);
  const tracked = useCallback<AnswerFileUploader>(
    async (questionUuid, file) => {
      setPending((count) => count + 1);
      try {
        return await uploader(questionUuid, file);
      } finally {
        setPending((count) => count - 1);
      }
    },
    [uploader],
  );
  return useMemo(
    () => ({ upload: uploader ? tracked : null, uploading: pending > 0 }),
    [uploader, tracked, pending],
  );
};
