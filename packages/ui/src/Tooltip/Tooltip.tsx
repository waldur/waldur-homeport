import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Slot } from '@radix-ui/react-slot';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import {
  ComponentPropsWithoutRef,
  forwardRef,
  ReactNode,
  useCallback,
  useRef,
  useState,
} from 'react';

import { cn } from '../cn';

export interface TooltipProps extends Omit<
  ComponentPropsWithoutRef<typeof TooltipPrimitive.Trigger>,
  'asChild' | 'children'
> {
  label: ReactNode;
  body?: ReactNode;
  children: ReactNode;
  side?: TooltipPrimitive.TooltipContentProps['side'];
  className?: string;
  contentClassName?: string;
  /**
   * Visual theme of the tooltip bubble:
   * - `'dark'` (default): Inverts against the page theme (dark bubble in light mode, light bubble in dark mode).
   * - `'light'`: Stays a fixed dark bubble regardless of the active theme mode.
   */
  theme?: 'light' | 'dark';
  /**
   * Removes the default 200px `max-width` limit, allowing the bubble
   * to size naturally according to its content.
   */
  autoWidth?: boolean;
  /**
   * Optional DOM `id` for the content element (useful for stable testing selectors
   * or external ARIA referencing). Radix handles accessibility IDs automatically.
   */
  id?: string;
  /**
   * Custom `z-index` for the tooltip overlay. Defaults to `1180`.
   * Can be increased (e.g. `9999`) when displayed above high-priority portaled elements.
   */
  zIndex?: number;
  /** Delay in milliseconds before showing the tooltip on hover. Defaults to `200`. */
  delayDuration?: number;
  /**
   * Trigger interaction mode:
   * - `'hover'` (default): Opens on pointer hover and keyboard focus using Radix Tooltip.
   * - `'click'`: Opens on click and dismisses on outside click or Escape using Radix Popover.
   */
  trigger?: 'hover' | 'click';
  /**
   * Keeps the full Radix `Provider`/`Root`/`Trigger` structure mounted even
   * on a render where `label` is currently falsy, instead of falling back
   * to the bare `Slot` passthrough below. Only `hover` mode honors this
   * (`click` always needs `label` to have anything to open).
   *
   * Use this when the SAME logical element's `label` toggles between empty
   * and a real value across renders — e.g. a tooltip that only applies
   * while its trigger is disabled. Without it, the element this wraps
   * unmounts and remounts every time `label` flips from falsy to truthy
   * (or back): `Slot` and the full Radix structure are different component
   * trees at the same position, so React discards and recreates whatever
   * `children` resolves to rather than reconciling it — losing focus and
   * invalidating any ref/DOM-node identity held on it. Confirmed via an
   * isolated RTL repro: capture the child via `getByRole`, toggle `label`
   * from empty to set, and the captured node's `isConnected` goes false.
   * Not needed when `label` is either always present or always absent for
   * a given call site — only when it toggles.
   */
  alwaysMount?: boolean;
}

/**
 * Computes style classes for the tooltip bubble.
 * - Uses explicit pixel values for padding and font sizing to preserve scaling with the 13px root.
 * - Uses `drop-shadow` instead of `box-shadow` so the shadow smoothly encapsulates both the bubble and arrow.
 */
const contentClassName = ({
  theme,
  autoWidth,
  hasBody,
  className,
}: {
  theme: 'light' | 'dark';
  autoWidth: boolean | undefined;
  hasBody: boolean;
  className: string | undefined;
}) =>
  cn(
    'rounded-lg text-xs leading-[17px] drop-shadow-[var(--tooltip-shadow)]',
    autoWidth ? 'max-w-none' : 'max-w-[200px]',
    hasBody ? 'p-[12px] text-left' : 'px-[12px] py-[8px] text-center',
    theme === 'dark'
      ? 'bg-gray-900 text-white dark:bg-gray-dark-50 dark:text-gray-dark-900'
      : 'bg-gray-900 text-white dark:bg-gray-dark-900',
    className,
  );

const arrowClassName = (theme: 'light' | 'dark') =>
  theme === 'dark'
    ? 'fill-gray-900 dark:fill-gray-dark-50'
    : 'fill-gray-900 dark:fill-gray-dark-900';

/**
 * Custom tooltip arrow.
 * The polygon base extends 1 unit past y=0 with visible overflow to slightly bleed into
 * the bubble body, preventing sub-pixel anti-aliasing hairline gaps at the seam.
 */
const bubbleArrow = (theme: 'light' | 'dark') => (
  <svg
    viewBox="0 0 30 10"
    preserveAspectRatio="none"
    width={10}
    height={5}
    className={cn('block overflow-visible', arrowClassName(theme))}
  >
    <polygon points="0,-1 30,-1 15,10" />
  </svg>
);

// The body is a softer tone than the label. The dark theme's bubble turns
// light in dark mode, so its body turns dark there too, or it is unreadable.
const bodyClassName = (theme: 'light' | 'dark') =>
  theme === 'dark'
    ? 'text-gray-300 dark:text-gray-dark-600'
    : 'text-gray-300 dark:text-gray-dark-300';

const bubbleChildren = (
  label: ReactNode,
  body: ReactNode,
  theme: 'light' | 'dark',
) => (
  <>
    <div className="font-medium">{label}</div>
    {body && (
      <div className={cn('mt-[4px] font-normal', bodyClassName(theme))}>
        {body}
      </div>
    )}
  </>
);

/**
 * Accessible Tooltip component backed by Radix UI primitives.
 *
 * Supports hover (Tooltip) and click (Popover) triggers, auto/capped widths,
 * and light/dark theme inversions.
 *
 * Uses `forwardRef` and `Slot` passthrough so it composes transparently inside
 * Radix `asChild` trigger chains (e.g. dropdown triggers or composite buttons).
 */
export const Tooltip = forwardRef<HTMLButtonElement, TooltipProps>(
  (
    {
      label,
      body,
      children,
      side = 'top',
      className,
      contentClassName: contentClassNameProp,
      theme = 'dark',
      autoWidth,
      id,
      zIndex = 1180,
      delayDuration = 200,
      trigger = 'hover',
      alwaysMount,
      ...rest
    },
    ref,
  ) => {
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const setTrigger = useCallback(
      (node: HTMLButtonElement | null) => {
        triggerRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );
    const [container, setContainer] = useState<Element>();
    // The trigger may be in a Picture-in-Picture window, or in a fullscreen
    // element, outside of which nothing is painted.
    const findContainer = (open: boolean) => {
      const home = triggerRef.current?.ownerDocument as
        (Document & { webkitFullscreenElement?: Element | null }) | undefined;
      if (open && home) {
        setContainer(
          home.fullscreenElement ?? home.webkitFullscreenElement ?? home.body,
        );
      }
    };

    if (!label && !(alwaysMount && trigger === 'hover'))
      return (
        <Slot ref={ref} className={className} {...rest}>
          {children}
        </Slot>
      );

    const bubbleClassName = contentClassName({
      theme,
      autoWidth,
      hasBody: !!body,
      className: contentClassNameProp,
    });

    if (trigger === 'click') {
      return (
        <PopoverPrimitive.Root>
          <PopoverPrimitive.Trigger
            asChild
            ref={ref}
            className={className}
            {...rest}
          >
            {children}
          </PopoverPrimitive.Trigger>
          <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content
              id={id}
              side={side}
              sideOffset={8}
              style={{ zIndex }}
              className={bubbleClassName}
            >
              {bubbleChildren(label, body, theme)}
              <PopoverPrimitive.Arrow asChild>
                {bubbleArrow(theme)}
              </PopoverPrimitive.Arrow>
            </PopoverPrimitive.Content>
          </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
      );
    }

    return (
      <TooltipPrimitive.Provider delayDuration={delayDuration}>
        <TooltipPrimitive.Root
          onOpenChange={findContainer}
          // Radix follows the pointer to the bubble on the page only, and
          // would leave the bubble open in another window.
          disableHoverableContent={
            container && container.ownerDocument !== document
          }
        >
          <TooltipPrimitive.Trigger
            asChild
            ref={setTrigger}
            className={className}
            {...rest}
          >
            {children}
          </TooltipPrimitive.Trigger>
          {label && (
            <TooltipPrimitive.Portal container={container}>
              <TooltipPrimitive.Content
                id={id}
                side={side}
                sideOffset={8}
                style={{ zIndex }}
                className={bubbleClassName}
              >
                {bubbleChildren(label, body, theme)}
                <TooltipPrimitive.Arrow asChild>
                  {bubbleArrow(theme)}
                </TooltipPrimitive.Arrow>
              </TooltipPrimitive.Content>
            </TooltipPrimitive.Portal>
          )}
        </TooltipPrimitive.Root>
      </TooltipPrimitive.Provider>
    );
  },
);
Tooltip.displayName = 'Tooltip';
