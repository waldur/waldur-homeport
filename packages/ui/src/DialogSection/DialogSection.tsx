import { HTMLAttributes, ReactNode, useId } from 'react';
import { getDateLocale } from 'waldur-i18n-runtime';

import { Badge } from '../Badge';
import { cn } from '../cn';

export interface DialogSectionProps extends Omit<
  HTMLAttributes<HTMLElement>,
  'title'
> {
  /** The section's heading. */
  title: ReactNode;
  /** A count badge after the title (formatted in the UI's language when a
   * number). */
  count?: number | ReactNode;
  /** A line or two under the heading: what the section shows, or the rule
   * it applies. */
  description?: ReactNode;
  /** A bordered box after the content: the rule applied to this object, a
   * worked example. */
  aside?: ReactNode;
  /** A small caps label at the top of the aside box ("This infosystem"). */
  asideTitle?: ReactNode;
  /** Buttons at the end of the heading row. */
  actions?: ReactNode;
  /** The heading element; `h3` by default, under a dialog's `h2` title. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
}

const HEADINGS = { 2: 'h2', 3: 'h3', 4: 'h4', 5: 'h5', 6: 'h6' } as const;

/**
 * One titled section of a dialog's body (or a panel's): a heading with an
 * optional count and actions, a description, the content and an optional
 * bordered aside. The `<section>` is named by its heading through
 * `aria-labelledby`, so it is a landmark a screen reader can jump to.
 */
export const DialogSection = ({
  title,
  count,
  description,
  aside,
  asideTitle,
  actions,
  headingLevel = 3,
  className,
  children,
  ...props
}: DialogSectionProps) => {
  const headingId = useId();
  const Heading = HEADINGS[headingLevel];
  const hasCount = count !== undefined && count !== null && count !== false;
  return (
    <section
      aria-labelledby={headingId}
      data-slot="dialog-section"
      className={cn('flex flex-col gap-3', className)}
      {...props}
    >
      {/* The heading and its description read as one: 4px apart, the
          content 12px under them. */}
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Heading
            id={headingId}
            className="m-0 flex items-center gap-2 text-sm font-semibold text-primary"
          >
            {title}
            {hasCount && (
              <Badge
                variant="neutral"
                size="sm"
                data-slot="dialog-section-count"
              >
                {typeof count === 'number'
                  ? new Intl.NumberFormat(getDateLocale()).format(count)
                  : count}
              </Badge>
            )}
          </Heading>
          {Boolean(actions) && (
            <div className="ms-auto flex flex-wrap items-center gap-2">
              {actions}
            </div>
          )}
        </div>
        {Boolean(description) && (
          <div className="flex flex-col gap-2 text-sm text-quaternary">
            {description}
          </div>
        )}
      </div>
      {children}
      {Boolean(aside) && (
        <div
          data-slot="dialog-section-aside"
          className="flex flex-col gap-2 rounded-lg border border-secondary p-3"
        >
          {Boolean(asideTitle) && (
            <div className="text-xs font-semibold uppercase text-tertiary">
              {asideTitle}
            </div>
          )}
          {aside}
        </div>
      )}
    </section>
  );
};
