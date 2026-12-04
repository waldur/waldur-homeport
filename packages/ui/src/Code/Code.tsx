import { ComponentPropsWithoutRef, forwardRef } from 'react';

import { cn } from '../cn';

// On semantic tokens, so it reads in light and dark alike. The inline code in
// rendered markdown (`.rich-text code`, src/tailwind.css) draws the same: keep
// the two in step. The arbitrary values name their type, so tailwind-merge
// tells the colour from the size when a caller passes its own.
const CODE_CLASSNAME =
  'mx-1.5 rounded-sm bg-[color:var(--bg-code)] px-1.5 py-px font-mono text-[length:inherit] leading-[inherit] font-normal break-words text-[color:var(--text-code)] [box-shadow:var(--inline-shadow)]';

/**
 * Inline code: an identifier, a value, a command or a path inside running
 * text, on semantic tokens (--text-code, --bg-code, --inline-shadow). It
 * styles itself, so it looks the same in the portal and in a micro-app,
 * which loads none of the portal's stylesheets; a caller's class wins
 * (`text-xs`, `text-quaternary`, `mx-0`).
 */
export const Code = forwardRef<HTMLElement, ComponentPropsWithoutRef<'code'>>(
  ({ className, ...props }, ref) => (
    // eslint-disable-next-line waldur-custom/no-raw-code-element -- the component itself
    <code
      ref={ref}
      data-slot="code"
      className={cn(CODE_CLASSNAME, className)}
      {...props}
    />
  ),
);
Code.displayName = 'Code';

/** A key or a shortcut to press, such as the search box's ⌘K hint. */
export const Kbd = forwardRef<HTMLElement, ComponentPropsWithoutRef<'kbd'>>(
  ({ className, ...props }, ref) => (
    // eslint-disable-next-line waldur-custom/no-raw-code-element -- the component itself
    <kbd
      ref={ref}
      data-slot="kbd"
      className={cn(
        'rounded-lg bg-quaternary px-1.5 py-0.5 font-sans text-xs leading-none text-secondary select-none',
        className,
      )}
      {...props}
    />
  ),
);
Kbd.displayName = 'Kbd';
