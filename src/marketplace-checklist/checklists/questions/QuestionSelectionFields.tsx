import { FC } from 'react';

import { composeValidators } from '@/core/validators';
import { NumberGroup } from '@/form';
import { FieldWarning } from '@/form/FieldWarning';
import { translate } from '@/i18n';
import { ChecklistQuestionForm } from '@/marketplace-checklist/types';

import {
  isYesNoOptions,
  minNotAboveMax,
  minSelectionsWithinOptions,
  positiveCount,
} from './countLimits';

/**
 * What a minimum count field says: how it works, or, on an optional
 * question, where it cannot be set and why, in plain view beside the field.
 */
export const minCountTexts = (required?: boolean) =>
  required
    ? {
        help: translate(
          'Fewer may be saved in a draft, but the question counts as answered only from this many. Leave empty for no minimum.',
        ),
      }
    : {
        description: translate(
          'Only a required question has a minimum: an optional one may be left unanswered. Mark the question as required to set one.',
        ),
      };

// A minimum is checked only while it applies: an optional question's is
// not saved.
const whenRequired =
  (validate) => (value, allValues: Record<string, unknown>) =>
    allValues?.required ? validate(value, allValues) : undefined;

const validateMinSelections = whenRequired(
  composeValidators(
    positiveCount,
    minNotAboveMax('max_selections'),
    minSelectionsWithinOptions,
  ),
);

/**
 * A multi-select whose options are just Yes and No: both may be chosen,
 * which a yes/no question never means.
 */
export const YesNoOptionsWarning: FC<{ options?: string[] }> = ({ options }) =>
  isYesNoOptions(options) ? (
    <div className="mb-4" data-testid="yes-no-options-warning">
      <FieldWarning
        error={translate(
          'The options are Yes and No, and a multi-select lets both be chosen. Use the Boolean question type for a yes/no question, or set the maximum selections to 1.',
        )}
      />
    </div>
  ) : null;

/**
 * How many options a multi-select's answer chooses: at most a maximum, and,
 * for a required question, at least a minimum to count as answered. Its
 * conflicts (a minimum above the maximum or the options) show as soon as
 * they arise, as the server would refuse them.
 */
export const QuestionSelectionFields: FC<{ values: ChecklistQuestionForm }> = ({
  values,
}) => (
  <>
    <NumberGroup
      name="min_selections"
      min={1}
      label={translate('Minimum selections')}
      disabled={!values.required}
      {...minCountTexts(values.required)}
      validate={validateMinSelections}
      forceTouched
      space={4}
    />
    <NumberGroup
      name="max_selections"
      min={1}
      label={translate('Maximum selections')}
      help={translate('Leave empty for no limit.')}
      validate={positiveCount}
      space={4}
    />
  </>
);

export const validateMinFilesCount = whenRequired(
  composeValidators(positiveCount, minNotAboveMax('max_files_count')),
);
