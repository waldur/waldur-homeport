import { useSref } from '@uirouter/react';
import React, { forwardRef } from 'react';

import {
  ButtonVariant,
  buttonVariants,
  cn,
  ButtonSize,
  type LinkRenderer,
} from 'waldur-ui';

import { isStateVisible } from './stateVisibility';

interface LinkProps {
  label?: React.ReactNode;
  children?: React.ReactNode;
  state: string;
  params?: object;
  buttonVariant?: ButtonVariant;
  /** Only meaningful alongside `buttonVariant`. Defaults to 'md', matching BaseButton. */
  buttonSize?: ButtonSize;
  /** Only meaningful alongside `buttonVariant`. Square, icon-sized hit target instead of content-driven width. */
  buttonIconOnly?: boolean;
  className?: string;
  target?: string;
  onClick?: (e?) => void;
  tabIndex?: number;
  id?: string;
  'aria-current'?: React.AriaAttributes['aria-current'];
  /** Overrides the 'button' role an `onClick` gives, for a link that navigates. */
  role?: React.AriaRole;
}

export const isModifiedClick = (e: React.MouseEvent) =>
  e.button > 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey;

/**
 * forwardRef so this can compose under a Radix `asChild` trigger/item —
 * Slot clones its child and attaches the ref Radix needs (a menu item's
 * roving-tabindex registration, a popper's anchor). See
 * ActionsDropdown.tsx's TableDropdownToggle for the same requirement
 * stated in more detail.
 */
export const Link = forwardRef<HTMLAnchorElement, LinkProps>(
  (
    {
      state,
      params,
      children,
      label,
      onClick,
      target,
      buttonVariant,
      buttonSize,
      buttonIconOnly,
      className,
      ...rest
    },
    ref,
  ) => {
    const sref = useSref(state || '404', params);

    // A link to a state this deployment has disabled is concealed: the content
    // stays, the URL does not. Without this the only gate is the transition hook
    // in transitions.ts, which lets the user reach the URL and then answers with
    // the feature-disabled page.
    if (state && !isStateVisible(state)) {
      return (
        <span ref={ref as any} className={className} {...rest}>
          {label || children}
        </span>
      );
    }

    return (
      // href arrives via the sref spread, which the rule cannot see. A real
      // anchor already activates on Enter, so no key handler is needed.
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events
      <a
        ref={ref}
        {...(state ? sref : {})}
        target={target}
        onClick={(e) => {
          sref.onClick?.(e);
          onClick?.(e);
          // Leave a modified click (Ctrl/Cmd/Shift/Alt) and a `target` link
          // to the browser, so "open in new tab" and `target="_blank"` work.
          if (!(isModifiedClick(e) || target)) {
            e.preventDefault();
          }
        }}
        className={cn(
          typeof (label || children) === 'string' &&
            !buttonVariant &&
            'bg-transparent text-brand-secondary hover:underline',
          buttonVariant &&
            buttonVariants({
              variant: buttonVariant,
              size: buttonSize,
              iconOnly: buttonIconOnly,
            }),
          className,
        )}
        role={onClick ? 'button' : undefined}
        data-slot={buttonVariant ? 'button-link' : undefined}
        {...rest}
      >
        {label || children}
      </a>
    );
  },
);
Link.displayName = 'Link';

/**
 * waldur-ui's `LinkProvider` renderer: a destination's `to` is a UI-Router
 * state name. `Link` also conceals links to states this deployment has
 * disabled.
 */
export const renderStateLink: LinkRenderer = (to, params) => (
  <Link state={to} params={params} />
);
