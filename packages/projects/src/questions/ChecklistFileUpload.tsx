import { FileIcon, TrashIcon } from '@phosphor-icons/react';
import { FC, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { FileRejection } from 'react-dropzone';
import { FieldInputProps } from 'react-final-form';
import {
  AttachmentCard,
  AttachmentCardList,
  UploadContainer,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, FormText, LoadingSpinner } from 'waldur-ui';

import {
  AnswerFileUploadContext,
  discardedFilesNotice,
  fileIdKey,
  StoredAnswerFile,
  storedAnswerFile,
  withUploadedFiles,
} from './answerFileUpload';
import { getFilesCountHint } from './questionTypes';

// Format for new file uploads (before backend processing)
interface FileUploadData {
  name: string;
  content: string; // base64 encoded
}

// Format for existing file answers (after backend processing)
interface ProcessedFileData {
  name: string;
  stored_file_id: string;
  mime_type?: string;
  size?: number;
}

// Combined type for form value
type FileAnswerData = FileUploadData | ProcessedFileData;

interface ChecklistFileUploadProps {
  input: FieldInputProps<FileAnswerData | FileAnswerData[] | null>;
  // Field types are typed as `unknown` on the generated SDK models, so accept
  // them loosely here and cast to concrete types where used.
  question: {
    uuid?: string;
    question_type?: string;
    allowed_file_types?: unknown;
    allowed_mime_types?: unknown;
    max_file_size_mb?: number | null;
    max_files_count?: number | null;
    min_files_count?: number | null;
    max_pdf_pages?: number | null;
  };
  /** Called with true when a file is rejected, false when accepted or error cleared. */
  onRejectionChange?: (hasError: boolean) => void;
  /**
   * The answer as last saved (the field's initial value): with an upload, a
   * stored file it does not name is uploaded but not saved yet, and is shown
   * so.
   */
  savedValue?: unknown;
}

/**
 * Convert a File to base64 encoded string
 */
const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Remove the data URL prefix (e.g., "data:application/pdf;base64,")
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

/**
 * Convert file extensions to MIME type accept format for react-dropzone
 */
const buildAcceptConfig = (
  fileTypes?: string[],
  mimeTypes?: string[],
): Record<string, string[]> | undefined => {
  if (!fileTypes?.length && !mimeTypes?.length) {
    return undefined; // Accept all files
  }

  const accept: Record<string, string[]> = {};

  if (mimeTypes?.length) {
    mimeTypes.forEach((mimeType) => {
      accept[mimeType] = fileTypes?.length ? fileTypes : [];
    });
  } else if (fileTypes?.length) {
    const extensionToMime: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.doc': 'application/msword',
      '.docx':
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.xls': 'application/vnd.ms-excel',
      '.xlsx':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.txt': 'text/plain',
      '.csv': 'text/csv',
      '.odt': 'application/vnd.oasis.opendocument.text',
    };

    fileTypes.forEach((ext) => {
      const mimeType = extensionToMime[ext.toLowerCase()];
      if (mimeType) {
        if (!accept[mimeType]) {
          accept[mimeType] = [];
        }
        accept[mimeType].push(ext);
      } else {
        if (!accept['application/octet-stream']) {
          accept['application/octet-stream'] = [];
        }
        accept['application/octet-stream'].push(ext);
      }
    });
  }

  return Object.keys(accept).length > 0 ? accept : undefined;
};

/**
 * Build a human-readable message for accepted file types and size limits
 */
const buildUploadMessage = (
  fileTypes?: string[],
  maxSizeMb?: number | null,
  maxCount?: number | null,
  isMultiple?: boolean,
  maxPdfPages?: number | null,
): string => {
  const parts: string[] = [];

  if (fileTypes?.length) {
    const formatted = fileTypes
      .map((ext) => ext.replace('.', '').toUpperCase())
      .join(', ');
    parts.push(formatted);
  }

  if (maxSizeMb) {
    parts.push(translate('max. {size} MB', { size: maxSizeMb }));
  }

  // Set only on a question that accepts PDF files alone.
  if (maxPdfPages) {
    parts.push(translate('max. {count} pages', { count: maxPdfPages }));
  }

  if (isMultiple && maxCount) {
    parts.push(translate('max. {count} files', { count: maxCount }));
  }

  return parts.length > 0
    ? `(${parts.join(', ')})`
    : translate('All file types accepted');
};

/**
 * Check if a value is a valid file answer (either new upload or processed)
 */
const isFileAnswer = (value: unknown): value is FileAnswerData => {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  // Check for new upload format (has content) or processed format (has stored_file_id)
  return (
    typeof obj.name === 'string' &&
    (typeof obj.content === 'string' || typeof obj.stored_file_id === 'string')
  );
};

/**
 * Get current files from form value (handles both single and multiple file formats)
 */
const getCurrentFiles = (
  value: FileAnswerData | FileAnswerData[] | null,
): FileAnswerData[] => {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(isFileAnswer);
  // Single file stored as object
  if (isFileAnswer(value)) {
    return [value];
  }
  return [];
};

/** The stored file ids an answer names. */
const savedFileIds = (value: unknown): Set<string | undefined> =>
  new Set(
    (Array.isArray(value) ? value : value ? [value] : []).map((entry) =>
      fileIdKey((entry as { stored_file_id?: unknown })?.stored_file_id),
    ),
  );

export const ChecklistFileUpload: FC<ChecklistFileUploadProps> = ({
  input,
  question,
  onRejectionChange,
  savedValue,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [rejectionError, setRejectionError] = useState<string | null>(null);
  // Earlier unsaved uploads the last one replaced, said apart from a refusal.
  const [replacedNotice, setReplacedNotice] = useState<string | null>(null);
  const upload = useContext(AnswerFileUploadContext);
  // The answer as it is once an upload ends, not as it was when it started:
  // a file removed meanwhile stays removed.
  const valueRef = useRef(input.value);
  valueRef.current = input.value;
  const isMultiple = question.question_type === 'multiple_files';
  const filesCountHint = getFilesCountHint(question);
  const allowedFileTypes = question.allowed_file_types as string[] | undefined;
  const allowedMimeTypes = question.allowed_mime_types as string[] | undefined;

  const currentFiles = useMemo(
    () => getCurrentFiles(input.value),
    [input.value],
  );
  const savedIds = useMemo(() => savedFileIds(savedValue), [savedValue]);

  const acceptConfig = useMemo(
    () => buildAcceptConfig(allowedFileTypes, allowedMimeTypes),
    [allowedFileTypes, allowedMimeTypes],
  );

  const uploadMessage = useMemo(
    () =>
      buildUploadMessage(
        allowedFileTypes,
        question.max_file_size_mb,
        question.max_files_count,
        isMultiple,
        question.max_pdf_pages,
      ),
    [
      allowedFileTypes,
      question.max_file_size_mb,
      question.max_files_count,
      isMultiple,
      question.max_pdf_pages,
    ],
  );

  const maxSizeBytes = question.max_file_size_mb
    ? question.max_file_size_mb * 1024 * 1024
    : undefined;

  const handleDropRejected = useCallback(
    (rejections: FileRejection[]) => {
      const hasFileTooLarge = rejections.some((r) =>
        r.errors.some((e) => e.code === 'file-too-large'),
      );
      const hasInvalidType = rejections.some((r) =>
        r.errors.some((e) => e.code === 'file-invalid-type'),
      );
      let errorMsg: string;
      if (hasFileTooLarge && question.max_file_size_mb) {
        errorMsg = translate(
          'File is too large. Maximum allowed size is {size} MB.',
          { size: question.max_file_size_mb },
        );
      } else if (hasInvalidType) {
        errorMsg = translate('File type is not allowed.');
      } else {
        errorMsg = translate('File could not be uploaded.');
      }
      setRejectionError(errorMsg);
      onRejectionChange?.(true);
    },
    [question.max_file_size_mb, onRejectionChange],
  );

  // Each file is sent to the checklist's upload, one request per file, and
  // the answer names the stored file. A file refused leaves the others: its
  // reason, as the backend gives it, stays under the question.
  const uploadFiles = useCallback(
    async (newFiles: File[]) => {
      const uploaded: StoredAnswerFile[] = [];
      const discarded: Array<{ stored_file_id: string; name: string }> = [];
      const refusals: string[] = [];
      let limit: number | null = null;
      for (const file of newFiles) {
        try {
          const response = await upload(question.uuid, file);
          uploaded.push(storedAnswerFile(response));
          discarded.push(...(response.discarded ?? []));
          limit = response.limit ?? null;
        } catch (error) {
          refusals.push(
            (error as Error)?.message ||
              translate('File could not be uploaded.'),
          );
        }
      }
      // A file this very drop uploaded may be pushed out by its last one.
      const gone = new Set(
        discarded.map((file) => fileIdKey(file.stored_file_id)),
      );
      const kept = uploaded.filter(
        (file) => !gone.has(fileIdKey(file.stored_file_id)),
      );
      if (kept.length || discarded.length) {
        const next = withUploadedFiles(
          getCurrentFiles(valueRef.current),
          kept,
          discarded,
          isMultiple,
        );
        input.onChange(
          isMultiple ? (next.length ? next : null) : (next[0] ?? null),
        );
      }
      setReplacedNotice(discardedFilesNotice(discarded, limit));
      if (refusals.length) {
        setRejectionError(refusals.join(' '));
        onRejectionChange?.(true);
      }
    },
    [upload, question.uuid, isMultiple, input, onRejectionChange],
  );

  const handleDrop = useCallback(
    async (newFiles: File[]) => {
      if (newFiles.length === 0) return;
      setRejectionError(null);
      setReplacedNotice(null);
      onRejectionChange?.(false);

      if (
        isMultiple &&
        question.max_files_count &&
        currentFiles.length + newFiles.length > question.max_files_count
      ) {
        setRejectionError(
          translate('Maximum number of files is {count}.', {
            count: question.max_files_count,
          }),
        );
        onRejectionChange?.(true);
        return;
      }

      setIsProcessing(true);
      try {
        if (upload && question.uuid) {
          await uploadFiles(newFiles);
          return;
        }
        // Without an upload to send them to, the files ride along with the
        // answers, base64 encoded.
        const convertedFiles: FileAnswerData[] = await Promise.all(
          newFiles.map(async (file) => ({
            name: file.name,
            content: await fileToBase64(file),
          })),
        );

        if (isMultiple) {
          // For multiple files, append to existing
          input.onChange([...currentFiles, ...convertedFiles]);
        } else {
          // For single file, store as single object (not array)
          input.onChange(convertedFiles[0]);
        }
      } finally {
        setIsProcessing(false);
      }
    },
    [
      currentFiles,
      isMultiple,
      question.max_files_count,
      question.uuid,
      input,
      upload,
      uploadFiles,
      onRejectionChange,
    ],
  );

  const handleRemove = useCallback(
    (fileName: string) => {
      const filtered = currentFiles.filter((file) => file.name !== fileName);
      if (isMultiple) {
        input.onChange(filtered.length > 0 ? filtered : null);
      } else {
        input.onChange(null);
      }
    },
    [currentFiles, isMultiple, input],
  );

  return (
    <>
      <UploadContainer
        onDrop={handleDrop}
        onDropRejected={handleDropRejected}
        message={uploadMessage}
        multiple={isMultiple}
        maxSize={maxSizeBytes}
        accept={acceptConfig}
        disabled={isProcessing}
      />
      {filesCountHint && (
        <FormText
          as="div"
          variant="muted"
          className="mt-1"
          data-testid="question-count-hint"
        >
          {filesCountHint}
        </FormText>
      )}
      {rejectionError && (
        <div
          className="text-danger text-xs mt-1"
          data-testid="file-upload-error"
        >
          {rejectionError}
        </div>
      )}
      {replacedNotice && (
        <FormText
          as="div"
          variant="muted"
          className="mt-1"
          data-testid="file-upload-replaced"
        >
          {replacedNotice}
        </FormText>
      )}

      {isProcessing && (
        <div className="flex items-center gap-1.5 mt-1.5 text-quaternary">
          <LoadingSpinner />
          <span>{translate('Processing files...')}</span>
        </div>
      )}

      {currentFiles.length > 0 && (
        <AttachmentCardList>
          {currentFiles.map((file, index) => (
            <li key={`${file.name}-${index}`}>
              <AttachmentCard
                thumb={<FileIcon size={22} weight="bold" />}
                title={file.name}
                subtitle={
                  !('stored_file_id' in file)
                    ? translate('Pending upload')
                    : upload && !savedIds.has(fileIdKey(file.stored_file_id))
                      ? translate('Uploaded, not saved yet')
                      : translate('Uploaded')
                }
                actions={
                  <BaseButton
                    tooltip={translate('Remove')}
                    onClick={() => handleRemove(file.name)}
                    iconNode={<TrashIcon weight="bold" />}
                    variant="tertiary-ghost"
                    size="sm"
                  />
                }
              />
            </li>
          ))}
        </AttachmentCardList>
      )}
    </>
  );
};
