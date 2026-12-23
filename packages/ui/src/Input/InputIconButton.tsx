import { ComponentPropsWithoutRef, forwardRef } from 'react';

import { cn } from '../cn';

/**
 * A plain icon that acts, inside a field's border: open the calendar, clear
 * the value, show a secret. Drawn like a select's caret and clear icons --
 * no box, no fill -- in the one colour every field's icons share
 * (`--input-icon`). Name it with `aria-label`. Focused from the keyboard
 * it takes the ring every other focusable control has, drawn tight around
 * the icon so it reads apart from the field's own.
 */
export const InputIconButton = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<'button'> & { 'aria-label': string }
>(({ className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    className={cn(
      'pointer-events-auto flex shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-[2px] text-[var(--input-icon)] transition-colors hover:text-[var(--input-icon-hover)] disabled:cursor-not-allowed disabled:text-[var(--input-disabled-text)]',
      'rounded-sm focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-0',
      className,
    )}
    {...props}
  />
));
InputIconButton.displayName = 'InputIconButton';
