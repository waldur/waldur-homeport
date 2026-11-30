import { CSSProperties, FC } from 'react';
import { FieldRenderProps } from 'react-final-form';
import { NumberInput } from 'waldur-ui';

// ── Base (Pure UI) ──────────────────────────────────────

interface BaseNumberFieldProps {
  value?: number | string;
  onChange?: (value: number | string) => void;
  onBlur?: () => void;
  name?: string;
  style?: CSSProperties;
  step?: number | string;
  min?: number | string;
  max?: number | string;
  unit?: string;
  /** The control height; `sm` fits a field into a table row. */
  size?: 'sm' | 'md' | 'lg';
  placeholder?: string;
  solid?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  id?: string;
  isInvalid?: boolean;
  /**
   * The up/down carets. They move by `step`, which a price cannot use: seven
   * decimals of precision make the caret's move invisible, and raising `step`
   * would make those decimals invalid.
   */
  showSteppers?: boolean;
  /** `buttons` puts minus and plus either side of a centred value, for a
   * count picked a step at a time; `carets` (default) is the up/down pair. */
  stepperLayout?: 'carets' | 'buttons';
  required?: boolean;
  'aria-label'?: string;
}

export const BaseNumberField: FC<BaseNumberFieldProps> = ({
  onChange,
  isInvalid,
  solid,
  ...rest
}) => (
  <NumberInput
    onValueChange={onChange}
    invalid={isInvalid}
    solid={solid}
    {...rest}
  />
);

// ── Field Adapter ───────────────────────────────────────

export interface NumberFieldProps extends Omit<
  BaseNumberFieldProps,
  'value' | 'onChange' | 'onBlur' | 'name'
> {
  input: FieldRenderProps<any>['input'];
  meta: FieldRenderProps<any>['meta'];
}

export const NumberField: FC<NumberFieldProps> = ({ input, meta, ...rest }) => (
  <BaseNumberField
    isInvalid={meta.touched && !!meta.error}
    {...rest}
    {...input}
  />
);
