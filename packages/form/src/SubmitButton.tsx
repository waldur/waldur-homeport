import { forwardRef, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, ButtonVariant, cn } from 'waldur-ui';

interface SubmitButtonProps {
  /** Loading/submitting state - shows spinner and disables button */
  submitting: boolean;
  /** Button text label */
  label?: ReactNode;
  /** Alternative to label - rendered as children */
  children?: ReactNode;
  /** Button ID attribute */
  id?: string;
  /** Disabled state (independent of submitting) */
  disabled?: boolean;
  /** Form validation state - disables button when true */
  invalid?: boolean;
  /** Button variant - defaults to 'primary' */
  variant?: ButtonVariant;
  /** Button size - defaults to 'lg' */
  size?: 'sm' | 'lg';
  /** Additional CSS classes. On a large button, a min-w class here
   * replaces the default --dialog-action-min-w floor. */
  className?: string;
  /** Button type - defaults to 'submit' */
  type?: 'submit' | 'button';
  /** Associates button with a form by ID (for buttons outside the form element) */
  form?: string;
  /** Tooltip shown only when button is disabled/pending */
  disabledReason?: string;
  /** Click handler */
  onClick?(event: React.MouseEvent<HTMLButtonElement>): void;
  /** Optional icon to display */
  iconNode?: ReactNode;
  /** Place icon on the left side (default: false, icon on right) */
  iconOnLeft?: boolean;
  /** Data attributes for testing/integration */
  [key: `data-${string}`]: string | undefined;
}

/**
 * SubmitButton - for form submission.
 * Defaults to large size (`size="lg"`).
 * Pass `size="sm"` for compact form contexts (popovers, inline forms).
 *
 * Forwards its ref to the <button>, so it can be the child of a Tooltip or
 * another Radix `asChild` trigger: without the ref the bubble has nothing to
 * position against and opens off screen.
 */
export const SubmitButton = forwardRef<HTMLButtonElement, SubmitButtonProps>(
  (
    {
      submitting,
      label,
      children,
      id,
      disabled,
      invalid,
      disabledReason,
      variant = 'primary',
      className,
      type = 'submit',
      form,
      onClick,
      iconNode,
      iconOnLeft = false,
      size = 'lg',
      ...rest
    },
    ref,
  ) => (
    <BaseButton
      ref={ref}
      id={id}
      label={children || label || translate('Submit')}
      onClick={onClick}
      iconNode={iconNode}
      iconRight={!iconOnLeft}
      className={cn(
        // A large SubmitButton is a dialog/form footer action: it carries the
        // same width floor as the CloseDialogButton beside it. A small one is
        // for a popover or an inline form, where the floor would be wrong.
        size === 'lg' && 'min-w-dialog-action',
        className,
      )}
      disabled={disabled || invalid}
      disabledReason={disabledReason}
      variant={variant}
      pending={submitting}
      size={size}
      type={type}
      form={form}
      {...rest}
    />
  ),
);
SubmitButton.displayName = 'SubmitButton';
