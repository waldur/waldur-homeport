import { ReactNode, useId } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
  cn,
} from 'waldur-ui';

export interface PageSectionProps {
  title: ReactNode;
  /** A sentence under the title. */
  description?: ReactNode;
  /** To the right of the title: the section's own actions or a link. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * A titled part of a page that is not a card itself: a heading over a grid
 * of cards, a row of quick actions. Named by its heading for assistive tech.
 */
export const PageSection = ({
  title,
  description,
  actions,
  children,
  className,
}: PageSectionProps) => {
  const headingId = useId();
  return (
    <section
      data-slot="page-section"
      aria-labelledby={headingId}
      className={cn('flex flex-col gap-3', className)}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        {/* The same title and subtitle as a card's header (SectionCard). */}
        <div className="flex min-w-0 flex-col">
          <CardTitle as="div" className="mb-0">
            <h2
              id={headingId}
              className="mb-0 text-xl leading-tight font-semibold"
            >
              {title}
            </h2>
          </CardTitle>
          {description ? (
            <div className="mt-1 font-normal text-quaternary">
              <p className="mb-0 text-sm">{description}</p>
            </div>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {children}
    </section>
  );
};

export interface SectionCardProps {
  /** For a link to the section: an "On this page" nav, a `#hash`. */
  id?: string;
  title: ReactNode;
  /** A sentence under the title. */
  description?: ReactNode;
  /** In the card's header, to the right of the title. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** For the content: `flex flex-col gap-3`, a grid. */
  contentClassName?: string;
  /** The chosen one of a set of cards: the library card's selected state. */
  selected?: boolean;
}

/**
 * A titled card: one section of an object's page or of a dashboard. Its
 * header is the portal's `Panel` header (`@/core/Panel`).
 */
export const SectionCard = ({
  id,
  title,
  description,
  actions,
  children,
  className,
  contentClassName,
  selected,
}: SectionCardProps) => (
  <Card id={id} bordered selected={selected} className={className}>
    <CardHeader>
      <div className="flex flex-col">
        <CardTitle as="div" className="mb-0">
          {/* Sized here, not by the portal's heading reset, so it reads the
            same in a micro-app: 18px semibold. */}
          <h3 className="mb-0 text-lg leading-tight font-semibold">{title}</h3>
        </CardTitle>
        {description ? (
          <div className="mt-1 font-normal text-quaternary">
            <p className="mb-0 text-sm">{description}</p>
          </div>
        ) : null}
      </div>
      <CardToolbar className="max-w-full">{actions}</CardToolbar>
    </CardHeader>
    {/* A table sits right under the header divider, as in the portal's
        ChartCard: a SimpleTable, or a Table, whose own card loses its
        rounded corners. */}
    <CardContent
      className={cn(
        '[&:has(>div>table,>[data-slot=card])]:pt-0 [&>[data-slot=card]]:rounded-none',
        contentClassName,
      )}
    >
      {children}
    </CardContent>
  </Card>
);
