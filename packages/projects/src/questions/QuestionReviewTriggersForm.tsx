import { CommaSeparatedListGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';

export const QuestionReviewTriggersForm = () => (
  <CommaSeparatedListGroup
    label={translate('Review keywords (comma-separated)')}
    description={translate(
      'Text answers containing these keywords will be flagged for review',
    )}
    name="review_answer_value"
  />
);
