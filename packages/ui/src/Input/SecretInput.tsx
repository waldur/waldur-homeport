import { EyeIcon, EyeSlashIcon } from '@phosphor-icons/react';
import { forwardRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';

import { Input, InputProps } from './Input';
import { InputGroup } from './InputGroup';
import { InputIconButton } from './InputIconButton';

export type SecretInputProps = Omit<InputProps, 'type'>;

/**
 * A password-style input with a show/hide button inside its right edge.
 * `autoComplete` defaults to `new-password` so browsers do not fill a stored
 * login into a token field.
 */
export const SecretInput = forwardRef<HTMLInputElement, SecretInputProps>(
  ({ autoComplete = 'new-password', ...props }, ref) => {
    const [shown, setShown] = useState(false);
    return (
      <InputGroup
        invalid={props.invalid}
        end={
          <InputIconButton
            title={shown ? translate('Hide') : translate('Show')}
            aria-label={translate('Show')}
            aria-pressed={shown}
            onClick={() => setShown((v) => !v)}
            className="p-0"
          >
            {shown ? (
              <EyeSlashIcon size={18} weight="bold" />
            ) : (
              <EyeIcon size={18} weight="bold" />
            )}
          </InputIconButton>
        }
      >
        <Input
          ref={ref}
          // Blacked out in feedback screenshots, shown or not.
          data-feedback-mask=""
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          {...props}
        />
      </InputGroup>
    );
  },
);
SecretInput.displayName = 'SecretInput';
