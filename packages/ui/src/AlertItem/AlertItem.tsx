import {
  CheckCircleIcon,
  XIcon,
  InfoIcon,
  WarningCircleIcon,
  WarningOctagonIcon,
} from '@phosphor-icons/react';
import { forwardRef, HTMLAttributes, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';

import { cn } from '../cn';
import {
  FeaturedIcon,
  FeaturedIconSize,
  FeaturedIconVariant,
} from '../FeaturedIcon';
import { Tooltip } from '../Tooltip';

export type AlertItemVariant = 'info' | 'success' | 'warning' | 'error';
export type AlertItemType = 'full-width' | 'floating';

export interface AlertItemProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'title'
> {
  title: ReactNode;
  titleAfter?: ReactNode;
  body?: ReactNode;
  actions?: ReactNode;
  variant?: AlertItemVariant;
  type?: AlertItemType;
  className?: string;
  /** FeaturedIcon size. Defaults to 'lg' (42px), the full-row look. */
  iconSize?: FeaturedIconSize;
  /** Extra classes for the icon, e.g. to override its default vertical offset. */
  iconClassName?: string;
  /**
   * Centre the title and body on the whole box, for alerts in a centred
   * context. An invisible copy of the icon balances the real one, so this
   * holds for any icon size. Not for alerts with `actions`.
   */
  centered?: boolean;
  /** Shows a close X at the top right, as on a Toast. */
  onDismiss?: () => void;
}

const ALERT_ICON: Record<
  AlertItemVariant,
  { icon: ReactNode; variant: FeaturedIconVariant }
> = {
  info: { icon: <InfoIcon weight="bold" />, variant: 'neutral' },
  success: { icon: <CheckCircleIcon weight="bold" />, variant: 'success' },
  warning: { icon: <WarningCircleIcon weight="bold" />, variant: 'warning' },
  error: { icon: <WarningOctagonIcon weight="bold" />, variant: 'danger' },
};

/**
 * AlertItem — notification / message row component.
 *
 * Values (expressed below as rem/px values matching design tokens and computed measurements):
 * - `full-width`: py-[1.23rem] px-0 (15.99px vertical padding) with a 1px border-bottom
 * - `floating`: p-[1.23rem] (15.99px padding all around), rounded-[0.475rem] (6.175px radius), full border, bg-primary
 * - Border color: var(--border-secondary) (#E4E7EC light / #1F242F dark)
 * - Row gap: gap-[0.846rem] (10.998px)
 * - Icon: FeaturedIcon size="lg" by default (42px outer ring, 32px inner, 24px icon)
 *   with -mt-[0.77rem] (-10.01px); `iconSize`/`iconClassName` let a caller
 *   (e.g. Toast, which uses the smaller 'md' default) override either.
 * - Title: text-sm (14px) font-medium (500) leading-5 (20px) text-primary
 * - Body: text-sm (14px) font-normal (400) leading-5 (20px) text-quaternary
 * - Actions: under the text for `floating` (mt-3, gap 12px); on the right
 *   for `full-width` (flex items-start pr-[2px] gap-[12px])
 */
export const AlertItem = forwardRef<HTMLDivElement, AlertItemProps>(
  (
    {
      title,
      titleAfter,
      body,
      actions,
      variant = 'info',
      type = 'full-width',
      className,
      iconSize = 'lg',
      iconClassName,
      centered = false,
      onDismiss,
      ...props
    },
    ref,
  ) => {
    const isFloating = type === 'floating';
    const iconProps = {
      icon: ALERT_ICON[variant].icon,
      size: iconSize,
      variant: ALERT_ICON[variant].variant,
      className: cn('-mt-[0.77rem]', iconClassName),
    };

    return (
      <div
        ref={ref}
        className={cn(
          'flex gap-[0.846rem]',
          isFloating
            ? 'p-[1.23rem] rounded-[0.475rem] border border-secondary bg-primary'
            : 'py-[1.23rem] px-0 border-b border-secondary',
          centered && 'text-center',
          className,
        )}
        {...props}
      >
        <FeaturedIcon {...iconProps} data-testid="alert-featured-icon" />
        <div className="grow">
          <div
            className={cn(
              'flex items-center flex-wrap gap-[0.616rem] mb-[0.308rem]',
              centered && 'justify-center',
            )}
          >
            <h6 className="m-0 text-sm font-medium leading-5 text-primary">
              {title}
            </h6>
            {titleAfter}
          </div>
          {Boolean(body) && (
            <div className="text-sm font-normal leading-5 text-quaternary">
              {body}
            </div>
          )}
          {/* Floating: the actions read as a row under the text, as in the
              design ("Dismiss  Reply"); full-width keeps them on the right. */}
          {isFloating && Boolean(actions) && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {actions}
            </div>
          )}
        </div>
        {!isFloating && Boolean(actions) && (
          <div className="flex items-start pr-[2px] gap-[0.924rem]">
            {actions}
          </div>
        )}
        {onDismiss && (
          <Tooltip label={translate('Dismiss')}>
            <button
              type="button"
              aria-label={translate('Dismiss')}
              onClick={onDismiss}
              className="inline-flex size-5 shrink-0 items-center justify-center text-quinary"
            >
              <XIcon size={20} weight="regular" />
            </button>
          </Tooltip>
        )}
        {centered && !actions && (
          // `invisible` keeps the space but hides it from screen readers too;
          // opacity-0 would still be announced.
          <span
            aria-hidden
            className="invisible flex shrink-0"
            data-testid="alert-icon-spacer"
          >
            <FeaturedIcon {...iconProps} data-testid="alert-icon-mirror" />
          </span>
        )}
      </div>
    );
  },
);

AlertItem.displayName = 'AlertItem';
