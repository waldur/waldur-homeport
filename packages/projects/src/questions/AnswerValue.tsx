import { FC } from 'react';
import { getApiEndpoint } from 'waldur-api-client';
import { formatE164PhoneNumber } from 'waldur-form';
import {
  formatDate,
  formatDateTime,
  parseCalendarDate,
  parseDate,
  translate,
} from 'waldur-i18n-runtime';
import { DASH_ESCAPE_CODE } from 'waldur-table';
import { SafeMarkdown } from 'waldur-ui';

import { FileLink, isFileUpload } from '../files';

import { formatScaleAnswer } from './scaleAnswer';

/** The API's origin, whose images (uploads) show; none if the client is not
 * configured. */
const apiOrigins = (): string[] | undefined => {
  try {
    const endpoint = getApiEndpoint();
    return endpoint ? [endpoint] : undefined;
  } catch {
    return undefined;
  }
};

// A named file, downloadable or not.
const isNamedFile = (value: unknown): value is { name: string } =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  typeof (value as Record<string, unknown>).name === 'string';

/** A stored file downloads; one not yet processed, or stored without an id
 * it can be fetched by, is only named. */
const FileAnswer: FC<{ file: { name: string } }> = ({ file }) =>
  isFileUpload(file) ? <FileLink file={file} /> : <span>{file.name}</span>;

/** What reading an answer needs of its question. A top-level question and a
 * question of a repeating group both carry it. */
export interface AnswerQuestion {
  question_type?: string;
  question_options?: ReadonlyArray<{ uuid: string; label: string }> | null;
  max_value?: string | null;
  likert_scale_length?: number | null;
  likert_low_label?: string | null;
  likert_high_label?: string | null;
}

/** A date or a timestamp as the reader's locale writes it, in a `<time>`.
 * A value that is not a date is shown as it was written. */
const DateAnswer: FC<{ value: string; withTime: boolean }> = ({
  value,
  withTime,
}) => {
  const parsed = withTime ? parseDate(value) : parseCalendarDate(value);
  if (!parsed.isValid) {
    return <>{value}</>;
  }
  return (
    <time dateTime={value}>
      {withTime ? formatDateTime(parsed) : formatDate(parsed)}
    </time>
  );
};

/** A Likert or rating answer on its scale ("Agree (4/5)", "7 / 10"), where
 * the question says how long the scale is; otherwise undefined. */
const scaleText = (question: AnswerQuestion, value: unknown) => {
  const known =
    question.question_type === 'likert'
      ? question.likert_scale_length != null || value === 'na'
      : question.question_type === 'rating' && question.max_value != null;
  return known
    ? formatScaleAnswer({
        question_type: question.question_type,
        answer: value,
        max_value: question.max_value,
        likert_scale_length: question.likert_scale_length,
        likert_low_label: question.likert_low_label,
        likert_high_label: question.likert_high_label,
      })
    : undefined;
};

/**
 * An answer, read-only, by its question's type: option labels for a select,
 * Yes/No, a phone number with its calling code apart, a date in the reader's
 * locale, rich text as sanitized markdown, a scale answer against its length,
 * and each file as a button that downloads it. Only a file stored under a UUID-shaped id is requested; any other is
 * shown by its name. A blank answer is the caller's to show.
 */
export const AnswerValue: FC<{ question: AnswerQuestion; value: unknown }> = ({
  question,
  value,
}) => {
  const type = question.question_type;
  if (type === 'phone_number' && typeof value === 'string') {
    // Stored in E.164 form; one saved before numbers were checked is shown
    // as it is.
    return <>{formatE164PhoneNumber(value)}</>;
  }
  if (type === 'single_select' || type === 'multi_select') {
    const values = Array.isArray(value) ? value : [value];
    // Some callers pass answers the backend has already turned into labels,
    // with no options on the question: those are shown as they are.
    if (!question.question_options?.length) {
      return <>{values.map(String).join(', ')}</>;
    }
    // An option removed since the answer was given has no label to show: it
    // is left out rather than shown by its UUID, which means nothing to a
    // reader.
    const labels = values
      .map(
        (uuid) =>
          question.question_options.find((option) => option.uuid === uuid)
            ?.label,
      )
      .filter((label): label is string => !!label);
    return labels.length ? <>{labels.join(', ')}</> : <>{DASH_ESCAPE_CODE}</>;
  }
  if (typeof value === 'boolean') {
    return <>{value ? translate('Yes') : translate('No')}</>;
  }
  if (isNamedFile(value)) {
    return <FileAnswer file={value} />;
  }
  if (Array.isArray(value) && value.length && value.every(isNamedFile)) {
    return (
      <span className="flex flex-col items-start">
        {value.map((file, index) => (
          <FileAnswer key={index} file={file} />
        ))}
      </span>
    );
  }
  if ((type === 'date' || type === 'datetime') && typeof value === 'string') {
    return <DateAnswer value={value} withTime={type === 'datetime'} />;
  }
  if (type === 'rich_text' && typeof value === 'string') {
    // Markdown, as the editor writes it; raw HTML in it is sanitized. An
    // answer is read by others (reviewers, providers): an image from another
    // site is a link, so the site cannot tell who opened the answer, and when.
    return (
      <SafeMarkdown
        text={value}
        remoteImages="link"
        imageOrigins={apiOrigins()}
      />
    );
  }
  const scale = scaleText(question, value);
  if (scale !== undefined) {
    return <>{scale}</>;
  }
  if (Array.isArray(value)) {
    return <>{value.map(String).join(', ')}</>;
  }
  // The line breaks of a long text are its author's.
  return <span className="whitespace-pre-line">{String(value)}</span>;
};
