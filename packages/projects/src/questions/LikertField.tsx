import classNames from 'classnames';
import { FC, useId, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Radio } from 'waldur-ui';

import { LikertConfig, LikertScaleLength } from './types';

const DEFAULT_LOW_LABEL = () => translate('Strongly disagree');
const DEFAULT_HIGH_LABEL = () => translate('Strongly agree');

const getMidLabels = (length: LikertScaleLength): string[] => {
  if (length === 3) {
    return [translate('Neither agree nor disagree')];
  }
  if (length === 7) {
    return [
      translate('Disagree'),
      translate('Somewhat disagree'),
      translate('Neither agree nor disagree'),
      translate('Somewhat agree'),
      translate('Agree'),
    ];
  }
  return [
    translate('Disagree'),
    translate('Neither agree nor disagree'),
    translate('Agree'),
  ];
};

interface LikertOption {
  value: number | 'na';
  label: string;
}

export const getLikertOptions = (config: LikertConfig): LikertOption[] => {
  const length = (config.likert_scale_length ?? 5) as LikertScaleLength;
  const low = config.likert_low_label?.trim() || DEFAULT_LOW_LABEL();
  const high = config.likert_high_label?.trim() || DEFAULT_HIGH_LABEL();
  const mids = getMidLabels(length);
  const labels = [low, ...mids, high];
  const options: LikertOption[] = labels.map((label, index) => ({
    value: index,
    label,
  }));
  if (config.likert_allow_na) {
    options.push({ value: 'na', label: translate('N/A') });
  }
  return options;
};

interface LikertFieldProps {
  input: {
    name: string;
    value: number | 'na' | undefined;
    onChange: (value: number | 'na') => void;
  };
  question?: LikertConfig;
  disabled?: boolean;
  inline?: boolean;
}

export const LikertField: FC<LikertFieldProps> = ({
  input,
  question,
  disabled,
  inline,
}) => {
  // Not the field's name: a page may show the question twice (a form and its
  // preview), and radios of one name are one group.
  const group = useId();
  const options = useMemo(() => getLikertOptions(question ?? {}), [question]);

  return (
    <div
      className={classNames(
        inline ? 'flex flex-wrap gap-3' : 'flex flex-col gap-1.5',
        disabled && 'pointer-events-none',
      )}
      aria-disabled={disabled || undefined}
    >
      {options.map((opt) => (
        <Radio
          name={group}
          checked={input.value === opt.value}
          onChange={() => input.onChange(opt.value)}
          readOnly={disabled}
          tabIndex={disabled ? -1 : undefined}
          key={String(opt.value)}
          label={opt.label}
        />
      ))}
    </div>
  );
};

export const LikertPreview: FC<{ config: LikertConfig }> = ({ config }) => (
  <LikertField
    input={{
      name: 'likert-preview',
      value: undefined,
      onChange: () => undefined,
    }}
    question={config}
    disabled
    inline
  />
);
