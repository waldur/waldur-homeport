import { FC } from 'react';
import { TechnicalAssessmentAnswer } from 'waldur-js-client';

import { formatE164PhoneNumber } from 'waldur-form';

import { FileLink, isFileUpload } from '@/project/metadata/ParsedAnswer';

/**
 * A step answer as its reader sees it: an attached file is a button that
 * downloads it (the media endpoint decides who may), anything else the
 * backend's text reading of the answer, a line per row for a repeating
 * group.
 */
export const StepAnswerValue: FC<{ answer: TechnicalAssessmentAnswer }> = ({
  answer,
}) => {
  const data: unknown = answer.answer_data;
  const files = (Array.isArray(data) ? data : [data]).filter(isFileUpload);
  if (files.length > 0) {
    return (
      <span className="flex flex-col items-start">
        {files.map((file) => (
          <FileLink key={file.stored_file_id} file={file} />
        ))}
      </span>
    );
  }
  // A phone number reads with its calling code apart (+372 5551234).
  if (answer.question_type === 'phone_number' && typeof data === 'string') {
    return <>{formatE164PhoneNumber(data)}</>;
  }
  if (answer.question_type === 'repeating_group') {
    // The backend writes a repeating group's answer a line per row.
    return <span className="whitespace-pre-line">{answer.answer_display}</span>;
  }
  return <>{answer.answer_display}</>;
};
