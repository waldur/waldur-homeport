import { ReactNode, useRef } from 'react';
import { FileRejection } from 'react-dropzone';
import {
  AttachmentCardList,
  AttachmentItemPending,
  UploadContainer,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { useNotify } from 'waldur-notifications';
import { FormText } from 'waldur-ui';

import {
  DocumentFormat,
  formatDocumentFormats,
  getDocumentAccept,
} from '../configuration/documentFormats';

import {
  AttachedDocument,
  sameFile,
  screenNewFiles,
} from './documentDuplicates';

const MAX_SIZE_MB = 25;

/**
 * Why each file was refused before it reached the list, one sentence per
 * file: the formats the call takes, or the size limit.
 */
const describeRejectedFiles = (
  rejections: FileRejection[],
  formats: string,
): string =>
  rejections
    .map(({ file, errors }) => {
      const codes = errors.map((error) => error.code);
      if (codes.includes('file-invalid-type')) {
        return translate(
          '{file} was not added: its format is not accepted. Accepted formats: {formats}.',
          { file: file.name, formats },
        );
      }
      if (codes.includes('file-too-large')) {
        return translate('{file} was not added: it is larger than {size} MB.', {
          file: file.name,
          size: MAX_SIZE_MB,
        });
      }
      return translate('{file} was not added: {reason}', {
        file: file.name,
        reason: errors.map((error) => error.message).join(' '),
      });
    })
    .join(' ');

/** A file the backend would not take on the last save, and why, as it
 * wrote it. */
export interface RefusedDocument {
  name: string;
  reason?: string;
}

export interface DocumentsInput {
  value?: FileList | File[] | '';
  onChange(files: File[]): void;
}

interface DocumentsUploadProps {
  /** The files chosen and not uploaded yet. */
  input: DocumentsInput;
  /** The formats the call accepts; every one when it sets none. */
  formats?: DocumentFormat[] | null;
  maxPdfPages?: number | null;
  /** How many documents the application needs; 0 when none are required. */
  minimum?: number;
  /** The documents already on the proposal: a copy of one is refused. */
  attached?: AttachedDocument[];
  refused?: RefusedDocument[];
  /** The attached documents as list items, after the chosen files. */
  attachedItems?: ReactNode;
}

/** How many documents the call asks for, and how many are still to be added. */
const MinimumHint = ({
  minimum,
  count,
}: {
  minimum: number;
  count: number;
}) => {
  const missing = minimum - count;
  return (
    <FormText as="div" className="mb-2" role="status">
      {minimum === 1
        ? translate('Upload at least 1 document.')
        : translate('Upload at least {count} documents.', {
            count: minimum,
          })}{' '}
      {missing > 0 &&
        (missing === 1
          ? translate('1 more is needed.')
          : translate('{count} more are needed.', { count: missing }))}
    </FormText>
  );
};

/**
 * Where an applicant adds supporting documents. Choosing a file only lists it:
 * the form that holds the files uploads them when it is saved.
 */
export const DocumentsUpload = ({
  input,
  formats,
  maxPdfPages,
  minimum = 0,
  attached = [],
  refused,
  attachedItems,
}: DocumentsUploadProps) => {
  const { showError } = useNotify();
  const pendingFiles = input.value ? Array.from(input.value) : [];
  // Hashing takes a moment: the files are added to the list as it stands
  // then, not as it stood when they were dropped.
  const pendingRef = useRef<File[]>(pendingFiles);
  pendingRef.current = pendingFiles;

  // A file already on the proposal, attached or pending, is refused at once
  // and by content, whatever its name: the backend would refuse it at save.
  // Drops are screened one after another, and each updates the list at once,
  // so a second drop sees the first one's files before the form re-renders.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const screenDrop = async (newFiles: File[]) => {
    const screened = await screenNewFiles(
      newFiles,
      pendingRef.current,
      attached,
    );
    if (screened.refused.length) showError(screened.refused.join(' '));
    if (screened.accepted.length) {
      const next = [...pendingRef.current, ...screened.accepted];
      pendingRef.current = next;
      input.onChange(next);
    }
  };
  const handleDrop = (newFiles: File[]) => {
    queueRef.current = queueRef.current
      .then(() => screenDrop(newFiles))
      .catch(() => undefined);
    return queueRef.current;
  };

  // Counted in PDF only, so said only where the call takes PDF.
  const pageLimit =
    !formats?.length || formats.includes('pdf') ? maxPdfPages : undefined;
  const formatNames = formatDocumentFormats(formats);

  return (
    <>
      {minimum > 0 && (
        <MinimumHint
          minimum={minimum}
          count={attached.length + pendingFiles.length}
        />
      )}
      <UploadContainer
        onDrop={handleDrop}
        // A file the picker refuses would otherwise vanish without a word.
        onDropRejected={(rejections) =>
          showError(describeRejectedFiles(rejections, formatNames))
        }
        message={
          pageLimit
            ? translate('{formats} (max. 25 MB, PDF max. {count} pages)', {
                formats: formatNames,
                count: pageLimit,
              })
            : translate('{formats} (max. 25 MB)', { formats: formatNames })
        }
        multiple={true}
        maxSize={MAX_SIZE_MB * 1024 * 1024}
        // The formats the call accepts: the backend refuses any other.
        accept={getDocumentAccept(formats)}
      />

      {/* Files the last save could not attach: they are no longer listed,
          so they are named here, with why. */}
      {refused?.map(({ name, reason }) => (
        <FormText
          key={name}
          as="div"
          variant="danger"
          data-testid="refused-document"
        >
          {reason
            ? translate('{file} was not attached. {reason}', {
                file: name,
                reason,
              })
            : translate('{file} was not attached', { file: name })}
        </FormText>
      ))}
      {pendingFiles.length > 0 || attachedItems ? (
        <AttachmentCardList className="mb-2.5">
          {pendingFiles.map((file) => (
            <li key={`${file.name}:${file.size}:${file.lastModified}`}>
              <AttachmentItemPending
                file={file}
                onCancel={(cancelled) =>
                  input.onChange(
                    pendingFiles.filter((other) => !sameFile(other, cancelled)),
                  )
                }
              />
            </li>
          ))}
          {attachedItems}
        </AttachmentCardList>
      ) : null}
    </>
  );
};
