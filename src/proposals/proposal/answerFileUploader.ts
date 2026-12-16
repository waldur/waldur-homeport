import type {
  AnswerFileUploadRequest,
  AnswerFileUploadResponse,
} from 'waldur-js-client';

import type { AnswerFileUploader } from 'waldur-projects';

import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { translate } from '@/i18n';

/** Every message of a refusal's body, however DRF nests them. */
const messagesOf = (value: unknown): string[] => {
  if (value === null || value === undefined || value === '') return [];
  if (typeof value !== 'object') return [String(value)];
  if (Array.isArray(value)) return value.flatMap(messagesOf);
  return Object.values(value).flatMap(messagesOf);
};

/**
 * Why a file was not uploaded, for the user under its question: the
 * backend's own refusal (its size, type, MIME type or page limit, a question
 * that takes no files), named by the file where the message does not name
 * it; a body too large for the server; or a request that never got an
 * answer.
 */
export const answerFileUploadError = (error: unknown, fileName: string) => {
  const status = (error as { status?: unknown })?.status;
  if (status === 413) {
    return translate('“{file}” is too large to send.', { file: fileName });
  }
  if (error instanceof TypeError || status === undefined) {
    return translate(
      '“{file}” could not be sent. Check your connection and try again.',
      { file: fileName },
    );
  }
  const reason = messagesOf(getErrorBody(error)).join(' ');
  if (!reason) {
    return translate('“{file}” could not be uploaded.', { file: fileName });
  }
  return reason.includes(fileName) ? reason : `“${fileName}”: ${reason}`;
};

/**
 * The uploader a checklist form gives its file questions, from the upload
 * action of the checklist it answers (`send`, multipart): the stored entry,
 * or an Error saying why the file was not taken.
 */
export const toAnswerFileUploader =
  (
    send: (
      body: AnswerFileUploadRequest,
    ) => Promise<{ data: AnswerFileUploadResponse }>,
  ): AnswerFileUploader =>
  async (questionUuid, file) => {
    try {
      const response = await send({ question_uuid: questionUuid, file });
      return response.data;
    } catch (error) {
      throw new Error(answerFileUploadError(error, file.name));
    }
  };
