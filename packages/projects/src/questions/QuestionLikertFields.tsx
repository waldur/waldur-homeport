import { FC } from 'react';
import { required, BooleanGroup, RadioGroup, StringGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';

import { AnsweredFields } from './AnsweredFields';
import { LikertScaleLength } from './types';

const getScaleOptions = (): Array<{
  value: LikertScaleLength;
  label: string;
}> => [
  { value: 3, label: translate('3 point') },
  { value: 5, label: translate('5 point') },
  { value: 7, label: translate('7 point') },
];

export const QuestionLikertFields: FC = () => (
  <>
    <AnsweredFields>
      <RadioGroup
        name="likert_scale_length"
        label={translate('Scale length')}
        required
        options={getScaleOptions()}
        orientation="horizontal"
        defaultValue={5}
        space={4}
      />
    </AnsweredFields>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
      <div>
        <StringGroup
          name="likert_low_label"
          placeholder={translate('Strongly disagree')}
          validate={required}
          label={translate('Low end label')}
          required
          space={4}
        />
      </div>
      <div>
        <StringGroup
          name="likert_high_label"
          placeholder={translate('Strongly agree')}
          validate={required}
          label={translate('High end label')}
          required
          space={4}
        />
      </div>
    </div>
    <AnsweredFields>
      <BooleanGroup
        name="likert_allow_na"
        label={translate('Allow "N/A" answer')}
        space={4}
      />
    </AnsweredFields>
  </>
);
