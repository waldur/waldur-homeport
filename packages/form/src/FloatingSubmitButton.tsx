import { FC, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { ButtonVariant, Tooltip } from 'waldur-ui';

import { FieldErrorMessage } from './FieldError';
import { FloatingButton } from './FloatingButton';
import { SubmitButton } from './SubmitButton';

interface OwnProps {
  label?: any;
  disabled?: boolean;
  submitting: boolean;
  errors?: Record<string, any>;
  variant?: ButtonVariant;
  /** Under the floating copy of the button only. */
  floatingNote?: ReactNode;
}

export const FloatingSubmitButton: FC<OwnProps> = ({
  label,
  disabled,
  submitting,
  errors,
  variant = 'primary',
  floatingNote,
}) => {
  const errorsExist = errors && Object.keys(errors).length > 0;
  return (
    <FloatingButton floatingNote={floatingNote}>
      <Tooltip
        label={errorsExist ? <FieldErrorMessage error={errors} center /> : null}
        autoWidth
        contentClassName="max-w-[225px]"
      >
        <SubmitButton
          submitting={submitting}
          variant={variant}
          disabled={disabled || errorsExist}
          label={label || translate('Submit')}
          className="w-full"
        />
      </Tooltip>
    </FloatingButton>
  );
};
