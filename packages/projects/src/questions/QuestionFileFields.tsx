import { FC } from 'react';
import { NumberGroup, CommaSeparatedListGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';

import {
  minCountTexts,
  validateMinFilesCount,
} from './QuestionSelectionFields';

const positivePages = (value) =>
  value !== null && value !== undefined && value !== '' && !(Number(value) >= 1)
    ? translate('Enter a number of at least 1.')
    : undefined;

// File constraints are validated by the backend (extension format, positive
// limits, MIME format), so this form only collects the values; the minimum
// count, which only a required question has, is checked here too. A page
// limit is taken only where the backend takes it, on a question that accepts
// PDF files alone, and says so where it is not.
export const QuestionFileFields: FC<{
  multiple?: boolean;
  /** Whether the question is required, which a minimum count needs. */
  required?: boolean;
  /** Whether the editor saves a minimum count of files. */
  countLimits?: boolean;
  /** Whether the editor saves a page limit: other editors don't show one. */
  pageLimit?: boolean;
  /** Whether the allowed types are PDF alone (see isPdfOnly). */
  pdfOnly?: boolean;
}> = ({ multiple, required, countLimits, pageLimit, pdfOnly }) => (
  <>
    <CommaSeparatedListGroup
      label={translate('Allowed file extensions')}
      space={4}
      help={translate(
        'Comma-separated list of extensions (e.g. .pdf, .docx). Leave empty to allow all.',
      )}
      name="allowed_file_types"
      placeholder=".pdf, .docx, .png"
    />

    <CommaSeparatedListGroup
      label={translate('Allowed MIME types')}
      space={4}
      help={translate(
        'Comma-separated list of MIME types (e.g. application/pdf, image/*). Leave empty to skip MIME validation.',
      )}
      name="allowed_mime_types"
      placeholder="application/pdf, image/*"
    />

    <NumberGroup
      name="max_file_size_mb"
      placeholder="10"
      label={translate('Maximum file size (MB)')}
      space={4}
      help={translate('Leave empty for no size limit.')}
    />

    {multiple && countLimits && (
      <NumberGroup
        name="min_files_count"
        min={1}
        label={translate('Minimum number of files')}
        disabled={!required}
        {...minCountTexts(required)}
        validate={validateMinFilesCount}
        forceTouched
        space={4}
      />
    )}

    {pageLimit && (
      <NumberGroup
        name="max_pdf_pages"
        min={1}
        label={translate('Maximum PDF pages')}
        disabled={!pdfOnly}
        validate={(value) => (pdfOnly ? positivePages(value) : undefined)}
        {...(pdfOnly
          ? {
              help: translate(
                'Most pages an uploaded PDF may have. Leave empty for no limit.',
              ),
            }
          : {
              description: translate(
                'Pages are counted in PDF files only: to set a page limit, allow .pdf and nothing else above, and no MIME type but application/pdf.',
              ),
            })}
        space={4}
      />
    )}

    {multiple && (
      <NumberGroup
        name="max_files_count"
        placeholder="5"
        label={translate('Maximum number of files')}
        space={4}
        help={translate('Leave empty for no limit.')}
      />
    )}
  </>
);
