const PDF_EXTENSION = '.pdf';
const PDF_MIME_TYPE = 'application/pdf';

const entries = (list: unknown): string[] =>
  Array.isArray(list)
    ? list
        .map((entry) => String(entry ?? '').trim())
        .filter((entry) => entry !== '')
    : [];

/**
 * Whether a file question accepts PDF files alone, as a page limit needs:
 * it restricts extensions or MIME types, and to `.pdf` and
 * `application/pdf` only. The same rule as the server's.
 */
export const isPdfOnly = (
  allowedFileTypes: unknown,
  allowedMimeTypes: unknown,
): boolean => {
  const fileTypes = entries(allowedFileTypes);
  const mimeTypes = entries(allowedMimeTypes);
  return (
    (fileTypes.length > 0 || mimeTypes.length > 0) &&
    fileTypes.every((type) => type.toLowerCase() === PDF_EXTENSION) &&
    mimeTypes.every((type) => type === PDF_MIME_TYPE)
  );
};
