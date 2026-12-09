import { PhoneIcon } from '@phosphor-icons/react';
import { FC, useCallback, useRef } from 'react';
import { FieldRenderProps } from 'react-final-form';

import { formatPhoneNumber } from './formatPhoneNumber';
import { BaseInputField, BaseInputFieldProps } from './InputField';

// ── Base (Pure UI) ──────────────────────────────────────

type BasePhoneNumberFieldProps = Omit<BaseInputFieldProps, 'type' | 'start'>;

const BasePhoneNumberField: FC<BasePhoneNumberFieldProps> = (props) => (
  <BaseInputField
    type="tel"
    start={<PhoneIcon size={20} weight="bold" />}
    {...props}
  />
);

// ── Field Adapter ───────────────────────────────────────

export interface PhoneNumberFieldProps extends Omit<
  BasePhoneNumberFieldProps,
  'value' | 'onChange' | 'onBlur' | 'onFocus' | 'name'
> {
  input: FieldRenderProps<any>['input'];
  meta: FieldRenderProps<any>['meta'];
}

export const PhoneNumberField: FC<PhoneNumberFieldProps> = ({
  input,
  meta,
  ...rest
}) => {
  // Only a number typed here is regrouped: one loaded into the field stays as
  // it was saved when the field is merely visited.
  const typed = useRef(false);
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      typed.current = true;
      input.onChange(e);
    },
    [input],
  );
  const handleBlur = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      const formatted = typed.current && formatPhoneNumber(e.target.value);
      if (formatted && formatted !== e.target.value) {
        input.onChange(formatted);
      }
      typed.current = false;
      input.onBlur(e);
    },
    [input],
  );

  return (
    <BasePhoneNumberField
      isInvalid={meta.touched && !!meta.error}
      {...rest}
      {...input}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
};
