import { FC, ReactNode, useState } from 'react';
import { get } from 'waldur-auth-core';
import { formatFilesize, translate } from 'waldur-i18n-runtime';
import { useNotify } from 'waldur-notifications';
import { BaseButton, saveFile } from 'waldur-ui';

/** A file an answer holds, as the backend stores it. */
export interface FileAttachment {
  name: string;
  size?: number;
  mime_type?: string;
  stored_file_id: string;
}

// The backend names a stored file by its UUID. An answer is written by its
// author, who can put any text in the id, and the id becomes part of a
// download URL fetched with the reader's credentials: only an id shaped like
// a UUID is taken as a stored file. Anything else is shown as text.
const STORED_FILE_ID =
  /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

/**
 * A file that was stored, with an id the media endpoint serves it by. An
 * answer missing either cannot be downloaded and is shown as text instead.
 */
export const isFileUpload = (value: unknown): value is FileAttachment => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const file = value as Record<string, unknown>;
  return (
    typeof file.name === 'string' &&
    typeof file.stored_file_id === 'string' &&
    STORED_FILE_ID.test(file.stored_file_id)
  );
};

/** The files an answer holds: one, several, or none. */
export const answerFiles = (value: unknown): FileAttachment[] =>
  (Array.isArray(value) ? value : [value]).filter(isFileUpload);

/**
 * Where a file link the API gave is fetched from. The API builds such links
 * from the host it was reached at, which behind a dev or preview proxy is
 * one the browser cannot reach: a link into the API is fetched through the
 * app's own API endpoint instead, by its path.
 */
const apiPath = (url: string): string => {
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.pathname.startsWith('/api/')) {
      // The request helper adds the endpoint and its `api` prefix.
      return parsed.pathname.slice('/api'.length) + parsed.search;
    }
  } catch {
    // Not a URL: leave it to the request to fail.
  }
  return url;
};

/**
 * Storage's suffix for a name already taken: `_` and seven random letters
 * and digits before the extension. A word of the name is lowercase, or a
 * capitalised word, and stays: `work_package.pdf`, `cv_English.pdf`. A
 * random suffix that happens to look like a word is left too, which keeps
 * a real name whole at the cost of a rare suffix showing.
 */
const TAKEN_NAME_SUFFIX =
  /_(?![a-z]{7}\.)(?![A-Z][a-z]{6}\.)[A-Za-z0-9]{7}(?=\.[^.]+$)/;

/**
 * The name an uploaded document is shown and saved by: storage keeps it
 * under a path, and adds a suffix when the name was taken. Only that suffix
 * is dropped.
 */
export const documentDisplayName = (fileName: string) =>
  (fileName.split('/').pop() ?? fileName).replace(TAKEN_NAME_SUFFIX, '');

/** Downloads a file from the API, with the reader's credentials. */
export const downloadApiFile = async (url: string, name: string) => {
  const blob = await get<Blob>(apiPath(url));
  saveFile(blob, name);
};

/** Downloads a file an answer holds, from the media endpoint. */
export const downloadMediaFile = (storedFileId: string, name: string) =>
  downloadApiFile(`/media/${encodeURIComponent(storedFileId)}/`, name);

/** A download button with its pending state and its failure notice. */
export const DownloadButton: FC<{
  label: ReactNode;
  /** The button's accessible name. */
  ariaLabel: string;
  download(): Promise<void>;
  variant?: 'text-primary' | 'tertiary';
  size?: 'sm' | 'md';
  iconNode?: ReactNode;
}> = ({
  label,
  ariaLabel,
  download,
  variant = 'text-primary',
  size,
  iconNode,
}) => {
  const { showErrorResponse } = useNotify();
  const [loading, setLoading] = useState(false);
  const run = async () => {
    setLoading(true);
    try {
      await download();
    } catch (error) {
      showErrorResponse(error, translate('File download failed'));
    } finally {
      setLoading(false);
    }
  };
  return (
    <BaseButton
      variant={variant}
      size={size}
      onClick={run}
      pending={loading}
      label={label}
      iconNode={iconNode}
      aria-label={ariaLabel}
    />
  );
};

/** A stored file as a button that downloads it, named with its size. */
export const FileLink: FC<{ file: FileAttachment }> = ({ file }) => {
  const sizeText = file.size ? ` (${formatFilesize(file.size, 'B')})` : '';
  return (
    <DownloadButton
      label={`${file.name}${sizeText}`}
      ariaLabel={translate('Download {file}', {
        file: `${file.name}${sizeText}`,
      })}
      download={() => downloadMediaFile(file.stored_file_id, file.name)}
    />
  );
};
