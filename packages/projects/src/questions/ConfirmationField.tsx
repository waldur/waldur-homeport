import { FC, ReactNode, useContext } from 'react';
import { Checkbox, cn } from 'waldur-ui';

import { AnswerErrorIdContext } from './answerComponents';

interface ConfirmationFieldProps {
  input: { value: unknown; onChange(value: boolean): void; onBlur?(): void };
  /** The statement beside the box. Without it the box is bare, for a form
   * that shows the question's text itself. */
  label?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  'aria-label'?: string;
}

/** A confirmation question's answer: a box to tick beside its statement. */
export const ConfirmationField: FC<ConfirmationFieldProps> = ({
  input,
  label,
  required,
  disabled,
  'aria-label': ariaLabel,
}) => (
  <Checkbox
    checked={input.value === true}
    onCheckedChange={input.onChange}
    onBlur={() => input.onBlur?.()}
    disabled={disabled}
    aria-required={required || undefined}
    aria-describedby={useContext(AnswerErrorIdContext)}
    aria-label={label ? undefined : ariaLabel}
    label={
      label && (
        <span
          className={cn(
            required &&
              "after:pl-[3.25px] after:font-bold after:text-danger after:content-['*']",
          )}
        >
          {label}
        </span>
      )
    }
  />
);
