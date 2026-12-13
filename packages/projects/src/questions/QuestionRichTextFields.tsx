import { FC } from 'react';
import { NumberGroup, RadioGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';

import { AnsweredFields } from './AnsweredFields';
import { RichTextToolbarLevel } from './types';

const getToolbarOptions = (): Array<{
  value: RichTextToolbarLevel;
  label: string;
}> => [
  {
    value: 'minimal',
    label: translate('Minimal — bold/italic/lists only'),
  },
  {
    value: 'standard',
    label: translate('Standard — adds headings, links, quote'),
  },
  {
    value: 'extended',
    label: translate('Extended — adds tables, code blocks'),
  },
];

export const QuestionRichTextFields: FC = () => (
  <>
    <AnsweredFields>
      <NumberGroup
        name="rich_text_char_limit"
        placeholder="5000"
        min={1}
        label={translate('Character limit')}
        space={4}
        help={translate('Leave empty for no limit.')}
      />
    </AnsweredFields>
    <RadioGroup
      name="rich_text_toolbar_level"
      label={translate('Toolbar level')}
      options={getToolbarOptions()}
      defaultValue="standard"
      space={4}
    />
  </>
);
