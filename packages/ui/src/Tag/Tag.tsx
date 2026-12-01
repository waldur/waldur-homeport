import {
  forwardRef,
  HTMLAttributes,
  MouseEvent,
  PropsWithChildren,
  Ref,
} from 'react';
import { translate } from 'waldur-i18n-runtime';

import { cn } from '../cn';

import { RemoveFilterBadgeButton } from './RemoveFilterBadgeButton';

interface TagBaseProps extends Omit<
  HTMLAttributes<HTMLElement>,
  'onClick' | 'children'
> {
  onClick?(e: MouseEvent<any>): void;
  size?: 'sm' | 'lg';
  className?: string;
}

export type TagProps = TagBaseProps &
  (
    | {
        as?: 'span';
        onClear?(e: MouseEvent<any>): void;
        /**
         * Accessible name of the remove button, e.g. "Remove Finland".
         * Defaults to "Remove {value}" when the tag's content is plain text,
         * else "Remove".
         */
        clearLabel?: string;
        disabled?: never;
      }
    | {
        /**
         * `'button'` renders a `<button type="button">` with the tag's look:
         * for a tag that opens something (a Popover, a Tooltip, a dialog).
         * The ref and every other prop reach the button, so it works as a
         * Radix `asChild` trigger. Pass `aria-label` when the text alone does
         * not say what it does. A button cannot hold the remove button, so
         * there is no `onClear`.
         */
        as: 'button';
        onClear?: never;
        clearLabel?: never;
        disabled?: boolean;
      }
  );

/**
 * Focus ring and cursor of a tag rendered as a button, the same as Badge's
 * `as="button"`: the ring stands 2px off the tag.
 */
const BUTTON_CLASSES =
  'cursor-pointer select-none appearance-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

export const Tag = forwardRef<HTMLElement, PropsWithChildren<TagProps>>(
  (
    {
      as = 'span',
      children,
      onClear,
      clearLabel,
      onClick,
      size,
      className,
      disabled,
      ...props
    },
    ref,
  ) => {
    const classes = cn(
      'inline-flex items-center gap-1 rounded-md border border-primary bg-primary text-secondary px-1.5',
      size === 'sm' && 'py-[1px] text-xs leading-4.5',
      size === 'lg' && 'py-[3px] text-sm leading-5',
      !size && 'py-[1px] text-sm leading-5',
      as === 'button'
        ? BUTTON_CLASSES
        : onClick && 'cursor-pointer select-none',
      className,
    );

    if (as === 'button') {
      return (
        <button
          {...props}
          ref={ref as Ref<HTMLButtonElement>}
          type="button"
          disabled={disabled}
          data-slot="tag"
          data-size={size}
          className={classes}
          onClick={onClick}
        >
          {children}
        </button>
      );
    }

    return (
      <span
        {...props}
        ref={ref}
        // A caller's role, tabIndex and key handler win; a clickable tag
        // only fills in what it needs to act as a button.
        role={props.role ?? (onClick ? 'button' : undefined)}
        tabIndex={props.tabIndex ?? (onClick ? 0 : undefined)}
        data-slot="tag"
        data-size={size}
        className={classes}
        onClick={onClick}
        onKeyDown={(e) => {
          props.onKeyDown?.(e);
          if (
            onClick &&
            !e.defaultPrevented &&
            (e.key === 'Enter' || e.key === ' ')
          ) {
            e.preventDefault();
            onClick(e as unknown as MouseEvent<HTMLSpanElement>);
          }
        }}
      >
        {children}
        {!!onClear && (
          <RemoveFilterBadgeButton
            size={size === 'sm' ? 10 : 12}
            onClick={onClear}
            label={
              clearLabel ??
              (typeof children === 'string' || typeof children === 'number'
                ? translate('Remove {value}', { value: children })
                : translate('Remove'))
            }
          />
        )}
      </span>
    );
  },
);
Tag.displayName = 'Tag';
