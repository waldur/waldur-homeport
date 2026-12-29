import { useField } from 'react-final-form';
import { formatJsxTemplate, translate } from 'waldur-i18n-runtime';
import { FormText, Code } from 'waldur-ui';

import { getOptionTransform, transformOptionValue } from '../optionTransform';

/**
 * The value mastermind will store for what the user typed, shown under an
 * option with a transform. Nothing is shown before a value is typed, or
 * while the value is invalid: it would not be saved.
 */
export const OptionTransformPreview = ({
  option,
  name,
}: {
  option;
  name: string;
}) => {
  const transform = getOptionTransform(option);
  const {
    input: { value },
    meta: { invalid },
  } = useField(name, { subscription: { value: true, invalid: true } });
  if (!transform || invalid || typeof value !== 'string' || value === '') {
    return null;
  }
  return (
    <FormText as="div" data-testid="option-transform-preview">
      {translate(
        'Will be saved as {value}',
        { value: <Code>{transformOptionValue(transform, value)}</Code> },
        formatJsxTemplate,
      )}
    </FormText>
  );
};
