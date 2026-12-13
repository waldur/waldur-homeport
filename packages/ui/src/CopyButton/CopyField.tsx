import { FC } from 'react';

import { cn } from '../cn';
import { Input, SecretInput } from '../Input';

import { CopyToClipboardButton } from './CopyToClipboardButton';

export interface CopyFieldProps {
  value: string;
  /** Masked like a password, with a show/hide button: a token, a key. */
  secret?: boolean;
  /** The copy button's accessible name and tooltip, when "Copy to
   * clipboard" does not say what it copies. Already translated. */
  copyLabel?: string;
  /** What was copied, in words ("API token"), for the feedback a
   * `CopyFeedbackProvider` gives. */
  name?: string;
  /** The input's accessible name, when no `FormLabel` names it. */
  'aria-label'?: string;
  placeholder?: string;
  solid?: boolean;
  className?: string;
}

/**
 * A value to copy: an invitation link, a feed URL, a token shown once. The
 * input is read-only, not disabled: a disabled input draws its text muted
 * and cannot be selected, so the value would be hard to read and impossible
 * to copy by hand. Focusing it selects the whole value. Inside a
 * `FormField` the field's `FormLabel` names the input.
 */
export const CopyField: FC<CopyFieldProps> = ({
  value,
  secret,
  copyLabel,
  name,
  className,
  ...inputProps
}) => {
  const Control = secret ? SecretInput : Input;
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <div className="min-w-0 grow">
        <Control
          value={value}
          readOnly
          onFocus={(event) => event.target.select()}
          {...inputProps}
        />
      </div>
      <CopyToClipboardButton
        value={value}
        size={20}
        buttonVariant="text-secondary"
        onlyButton
        label={copyLabel}
        verbose={name}
      />
    </div>
  );
};
