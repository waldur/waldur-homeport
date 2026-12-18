import { getApiEndpoint } from 'waldur-api-client';
import { formatE164PhoneNumber } from 'waldur-form';
import { formatDate, formatDateTime, translate } from 'waldur-i18n-runtime';
import { QuestionWithAnswer } from 'waldur-js-client';
import {
  DependencyCheck,
  getRowShownChildren,
  getShownChildren,
  RepeatingGroupQuestion,
} from 'waldur-projects';
import { answerFiles, FileLink } from 'waldur-proposals';
import { SafeMarkdown } from 'waldur-ui';

/** The API's origin, whose images (uploads) show; none if the client is not
 * configured. */
const apiOrigins = (): string[] => {
  try {
    return [getApiEndpoint()];
  } catch {
    return [];
  }
};

interface Option {
  uuid: string;
  label: string;
}

/** What an answer is read by: a top-level question, or a repeating group's. */
interface AnswerQuestion {
  question_type: string;
  question_options?: unknown;
  children?: readonly unknown[];
  [key: string]: any;
}

const isEmpty = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/**
 * A repeating group's rows, a line each: its cells, each read as its
 * question's type reads it (a file downloads, an option shows its label),
 * only the questions the answers show in that row.
 */
const RowsAnswer = ({
  question,
  rows,
  meetsDependencies,
}: {
  question: AnswerQuestion;
  rows: unknown[];
  meetsDependencies?: DependencyCheck;
}) => {
  const group = question as unknown as RepeatingGroupQuestion;
  const shown = new Set(getShownChildren(group, meetsDependencies));
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {rows.map((row, index) => (
        <li
          key={index}
          aria-label={translate('Row {number}', { number: index + 1 })}
        >
          {getRowShownChildren(group, row, meetsDependencies)
            .filter((child) => shown.has(child))
            .map((child) => {
              const cell = (row as Record<string, unknown>)?.[child.uuid];
              return isEmpty(cell) ? null : (
                <div key={child.uuid} className="flex flex-wrap gap-x-1">
                  <span className="text-tertiary">{child.description}:</span>
                  <AnswerValue question={child} value={cell} />
                </div>
              );
            })}
        </li>
      ))}
    </ul>
  );
};

/**
 * An answer to the application form, read-only, by its question's type:
 * option labels for a select, Yes/No, a date in the reader's locale, rich
 * text as sanitised markdown, a phone number with its calling code apart,
 * stored files as buttons that download them, and a repeating group's rows
 * with each cell read the same way. The portal's reader
 * (src/project/metadata/AnswerValue) does the same with more of the
 * portal's own pieces; this is the part a reader of a proposal needs.
 * `value` is a repeating group's cell; a top-level answer is the question's.
 */
export const AnswerValue = ({
  question,
  value: cellValue,
  meetsDependencies,
}: {
  question: AnswerQuestion;
  value?: unknown;
  meetsDependencies?: DependencyCheck;
}) => {
  const value: unknown =
    cellValue === undefined
      ? (question as QuestionWithAnswer).existing_answer?.answer_data
      : cellValue;
  const type = question.question_type;
  if (isEmpty(value)) {
    return <span className="text-quaternary">{translate('No answer')}</span>;
  }
  const files = answerFiles(value);
  if (files.length) {
    return (
      <span className="flex flex-col items-start">
        {files.map((file, index) => (
          <FileLink key={`${index}:${file.stored_file_id}`} file={file} />
        ))}
      </span>
    );
  }
  if (type === 'repeating_group' && Array.isArray(value)) {
    return (
      <RowsAnswer
        question={question}
        rows={value}
        meetsDependencies={meetsDependencies}
      />
    );
  }
  if (type === 'single_select' || type === 'multi_select') {
    const options = (question.question_options ?? []) as Option[];
    const values = Array.isArray(value) ? value : [value];
    if (!options.length) {
      return <>{values.map(String).join(', ')}</>;
    }
    // An option removed since the answer was given is left out, rather than
    // shown by its UUID.
    return (
      <>
        {values
          .map((uuid) => options.find((option) => option.uuid === uuid)?.label)
          .filter(Boolean)
          .join(', ')}
      </>
    );
  }
  if (typeof value === 'boolean') {
    return <>{value ? translate('Yes') : translate('No')}</>;
  }
  if (type === 'phone_number' && typeof value === 'string') {
    return <>{formatE164PhoneNumber(value)}</>;
  }
  if (type === 'date' && typeof value === 'string') {
    return <time dateTime={value}>{formatDate(value)}</time>;
  }
  if (type === 'datetime' && typeof value === 'string') {
    return <time dateTime={value}>{formatDateTime(value)}</time>;
  }
  if (type === 'rich_text' && typeof value === 'string') {
    // An applicant wrote it: an image from another site is a link, so that
    // site cannot tell which expert opened the proposal, and when.
    return (
      <SafeMarkdown
        text={value}
        remoteImages="link"
        imageOrigins={apiOrigins()}
      />
    );
  }
  if (Array.isArray(value)) {
    return <>{value.map(String).join(', ')}</>;
  }
  if (typeof value === 'object') {
    // A file that was never stored: its name, never its other fields.
    const name = (value as { name?: unknown }).name;
    return <>{typeof name === 'string' ? name : ''}</>;
  }
  return <span className="whitespace-pre-line">{String(value)}</span>;
};
