import type { SupportingDocumentationTypesEnum } from 'waldur-js-client';

export type DocumentFormat = SupportingDocumentationTypesEnum;

/** The formats a supporting document may have, as the backend names them,
 * with what the file picker accepts for each. The backend's list of
 * accepted document formats is the same one, so a call that sets none
 * accepts all of these. */
export const DOCUMENT_FORMATS: Record<
  DocumentFormat,
  { label: string; accept: Record<string, string[]> }
> = {
  pdf: { label: 'PDF', accept: { 'application/pdf': ['.pdf'] } },
  png: { label: 'PNG', accept: { 'image/png': ['.png'] } },
  jpeg: { label: 'JPG/JPEG', accept: { 'image/jpeg': ['.jpg', '.jpeg'] } },
  doc: { label: 'DOC', accept: { 'application/msword': ['.doc'] } },
  docx: {
    label: 'DOCX',
    accept: {
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        ['.docx'],
    },
  },
  odt: {
    label: 'ODT',
    accept: { 'application/vnd.oasis.opendocument.text': ['.odt'] },
  },
};

const ALL_FORMATS = Object.keys(DOCUMENT_FORMATS) as DocumentFormat[];

/** The formats a call accepts: those it lists, or every one when it lists
 * none. */
const getDocumentFormats = (
  formats?: DocumentFormat[] | null,
): DocumentFormat[] => {
  const known = (formats ?? []).filter((format) => format in DOCUMENT_FORMATS);
  return known.length ? known : ALL_FORMATS;
};

export const getDocumentAccept = (
  formats?: DocumentFormat[] | null,
): Record<string, string[]> =>
  Object.assign(
    {},
    ...getDocumentFormats(formats).map(
      (format) => DOCUMENT_FORMATS[format].accept,
    ),
  );

export const formatDocumentFormats = (formats?: DocumentFormat[] | null) =>
  getDocumentFormats(formats)
    .map((format) => DOCUMENT_FORMATS[format].label)
    .join(', ');
