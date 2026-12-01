import { QuestionIcon } from '@phosphor-icons/react';
import { forwardRef, ReactNode } from 'react';

import { BaseButton, BaseButtonProps, LinkButton } from '../Button';
import { cn } from '../cn';

export interface ExplainerButtonProps extends Omit<
  BaseButtonProps,
  'label' | 'onClick' | 'variant' | 'iconNode' | 'children'
> {
  /** Already translated by the caller: "How it works", "How is this
   * calculated?". */
  label: string;
  /** Opens the explanation; the dialog (and lazy-loading it) is the app's. */
  onClick(): void;
  /**
   * `button` (default): a tertiary button with the icon, beside a page's or
   * a card's other actions. `link`: a `LinkButton`, for a tile's footer or
   * a line of text; it shows an icon only when one is passed.
   */
  variant?: 'button' | 'link';
  /** Defaults to a question mark for `button`; none for `link`. */
  icon?: ReactNode;
}

/**
 * The "How it works" trigger: a button that opens an explanation of how a
 * page or a figure works. Only the trigger lives here; the app opens its own
 * dialog from `onClick`. A forwardRef, so it also works as a Radix `asChild`
 * trigger.
 */
export const ExplainerButton = forwardRef<
  HTMLButtonElement,
  ExplainerButtonProps
>(
  (
    { label, onClick, variant = 'button', icon, size, className, ...rest },
    ref,
  ) =>
    variant === 'link' ? (
      <LinkButton
        ref={ref}
        data-slot="explainer-button"
        id={rest.id}
        disabled={rest.disabled}
        data-testid={(rest as { 'data-testid'?: string })['data-testid']}
        onClick={onClick}
        className={cn(icon && 'inline-flex items-center gap-1', className)}
      >
        {icon}
        {label}
      </LinkButton>
    ) : (
      <BaseButton
        ref={ref}
        data-slot="explainer-button"
        {...rest}
        label={label}
        onClick={onClick}
        iconNode={icon ?? <QuestionIcon weight="bold" />}
        variant="tertiary"
        size={size}
        className={className}
      />
    ),
);
ExplainerButton.displayName = 'ExplainerButton';
