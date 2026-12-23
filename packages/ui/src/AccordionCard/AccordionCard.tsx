import { FC, PropsWithChildren, ReactNode, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';

import { Badge } from '../Badge';
import { ButtonCaret } from '../Button';
import { cn } from '../cn';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../Collapsible';

export interface AccordionCardProps extends PropsWithChildren {
  title: ReactNode;
  /**
   * A count shown after the title as a small neutral badge, e.g. the number
   * of items in the body. `0` shows; leave it out for no badge.
   */
  count?: number;
  subtitle?: string;
  actions?: ReactNode;
  id?: string;
  className?: string;
  titleClassName?: string;
  /** For the body, as Panel's: `pt-0` for a table that starts under the header. */
  bodyClassName?: string;
  defaultOpen?: boolean;
  /** Controlled open state - when provided, component becomes controlled */
  isOpen?: boolean;
  /** Callback when accordion is toggled - required for controlled mode */
  onToggle?: (isOpen: boolean) => void;
  /** Header on a tinted strip spanning the card's full width. */
  solid?: boolean;
  /** Compact header and body, smaller muted title. */
  secondary?: boolean;
  /** Slim header and body, for cards nested in dialogs. */
  size?: 'sm';
  /**
   * The card can't be folded or unfolded: its toggles are disabled (out of
   * the tab order), and the card is marked `data-state="locked"`.
   */
  disabled?: boolean;
  /**
   * On a phone, `actions` take a full-width row under the title, as a
   * table's toolbar does, while the caret stays beside the title.
   */
  actionsBelowOnPhone?: boolean;
}

/**
 * A card whose body folds away under its header, on waldur-ui's Radix
 * Collapsible. `keepMounted`: several cards wrap react-final-form fields,
 * which must keep their values and validation while folded.
 *
 * Spacing is in rem (`$card-px` 1.85rem, `$card-py`
 * 1.23rem), so it keeps scaling with the app's responsive root font size;
 * colours come from the `--card-bg` / `--border-secondary` tokens in
 * waldur-design-tokens and card.css.
 */
export const AccordionCard: FC<AccordionCardProps> = (props) => {
  const isControlled = props.isOpen !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(
    Boolean(props.defaultOpen),
  );
  const open = isControlled ? props.isOpen : uncontrolledOpen;

  const onOpenChange = (next: boolean) => {
    if (!isControlled) setUncontrolledOpen(next);
    props.onToggle?.(next);
  };

  return (
    <Collapsible
      open={open}
      onOpenChange={onOpenChange}
      disabled={props.disabled}
      keepMounted
    >
      <div
        id={props.id}
        data-slot="accordion-card"
        data-state={props.disabled ? 'locked' : undefined}
        className={cn(
          // min-w-0: so a card in a flex/grid row can
          // shrink and let wide content scroll instead of widening it.
          'flex min-w-0 flex-col rounded-lg border border-solid border-secondary bg-primary',
          props.solid && 'overflow-hidden',
          props.secondary && 'pb-[4px]',
          props.size === 'sm' && 'py-[0.307rem]',
          props.className,
        )}
      >
        <div
          data-slot="accordion-card-header"
          className={cn(
            'flex flex-nowrap items-center justify-between text-sm font-bold text-[color:var(--card-header-text)]',
            'mx-[1.85rem] min-h-[70px] pt-[1.85rem] pb-[1.23rem]',
            open && 'border-b border-solid border-secondary',
            props.solid &&
              'mx-0 min-h-[48px] bg-[var(--card-header-solid-bg)] px-[1.85rem] text-[color:var(--card-title-text)]',
            props.secondary &&
              'mx-[1.23rem] min-h-[42px] pt-[calc(0.923rem-1px)] pb-[calc(0.615rem-1px)]',
            props.size === 'sm' && 'mx-[1.23rem] min-h-[36px] p-0',
            props.actionsBelowOnPhone && 'page-max-sm:flex-wrap',
          )}
        >
          {/* The title is the control, not the whole header: a header that
              is itself a button cannot legally contain the buttons `actions`
              place inside it. The title grows to fill the strip up to the
              toolbar, so the clickable area covers the header. */}
          <CollapsibleTrigger
            className={cn(
              'grow border-0 bg-transparent p-0 text-start text-inherit',
              props.actionsBelowOnPhone && 'page-max-sm:flex-1',
            )}
          >
            <span
              className={cn(
                'block text-base leading-[1.2] font-semibold text-[color:var(--card-title-text)]',
                // leading after the size: tailwind-merge drops an earlier
                // leading-* when a later text-* size overrides the font size.
                props.secondary &&
                  'text-sm leading-[1.2] text-[color:var(--card-title-secondary-text)]',
                props.titleClassName,
              )}
            >
              {props.count !== undefined ? (
                <span className="inline-flex items-center gap-2">
                  {props.title}
                  {/* Collapsed away by the flex layout, but keeps the
                      title and count apart in the accessible name. */}{' '}
                  <Badge
                    variant="neutral"
                    size="sm"
                    data-slot="accordion-card-count"
                  >
                    {props.count}
                  </Badge>
                </span>
              ) : (
                props.title
              )}
            </span>
            {props.subtitle && (
              <small className="mt-[0.5rem] block text-sm font-normal text-quaternary">
                {props.subtitle}
              </small>
            )}
          </CollapsibleTrigger>
          <div
            className={cn(
              'my-[4px] ml-[0.5rem] flex items-center gap-[0.924rem] self-start',
              props.actionsBelowOnPhone && 'page-max-sm:contents',
            )}
          >
            {Boolean(props.actions) && (
              <div
                className={cn(
                  'flex gap-[0.924rem]',
                  props.actionsBelowOnPhone &&
                    'page-max-sm:order-last page-max-sm:w-full page-max-sm:pt-3',
                )}
              >
                {props.actions}
              </div>
            )}
            {/* Bare on purpose: a tooltip on every caret in the app would be
                noise. */}
            <CollapsibleTrigger
              className={cn(
                'flex border-0 bg-transparent p-0 text-inherit',
                props.actionsBelowOnPhone && 'page-max-sm:self-start',
              )}
              aria-label={translate('Toggle')}
            >
              <ButtonCaret isOpen={open} />
            </CollapsibleTrigger>
          </div>
        </div>
        <CollapsibleContent>
          <div
            className={cn(
              'px-[1.85rem] py-[1.23rem]',
              // A divided list opening the body pads its own first row: the
              // body's padding on top of it set that row apart from the rest.
              'has-[>[data-slot=property-list][data-variant=divided]:first-child]:pt-0 has-[>:first-child>[data-slot=property-list][data-variant=divided]:first-child]:pt-0',
              props.secondary &&
                'px-[1.23rem] pt-[1.23rem] pb-[calc(0.923rem-4px)]',
              props.size === 'sm' && 'p-[1.23rem] pb-[0.923rem]',
              // A property list's first row pads itself under the header,
              // as in a PropertyCard; the body adds no gap on top of it.
              '[&:has(>[data-slot=property-list]:first-child,>:first-child>[data-slot=property-list]:first-child)]:pt-0',
              props.bodyClassName,
            )}
          >
            {props.children}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
};
