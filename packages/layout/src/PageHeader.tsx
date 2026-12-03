import { ReactNode, useMemo } from 'react';
import { cn, IBreadcrumbItem, useBreadcrumbs } from 'waldur-ui';

export interface PageHeaderProps {
  title: ReactNode;
  /** What the page is for, in a sentence, under the title. */
  description?: ReactNode;
  /** The page's own actions, to the right of the title on a wide screen. */
  actions?: ReactNode;
  /**
   * Where the page sits: shown in the app's top bar (AppShell), as the
   * portal shows a page's trail in its header.
   */
  breadcrumbs?: IBreadcrumbItem[];
  /**
   * A short line above the title instead of breadcrumbs: the organisation,
   * or a link back to the project the page belongs to.
   */
  context?: ReactNode;
  /**
   * After the title: the object's state. A page about one object (a
   * resource, a project) uses the portal's hero card instead.
   */
  badge?: ReactNode;
  className?: string;
}

/**
 * Hands the page's trail to the app's bar while the header is mounted.
 * Callers build the items inline: keep one array while they read the same,
 * or every render would set the trail again.
 */
const PageTrail = ({ items }: { items: IBreadcrumbItem[] }) => {
  const signature = JSON.stringify(
    items.map(({ key, text, to, active }) => [key, text, to, active]),
  );

  const stable = useMemo(() => items, [signature]);
  useBreadcrumbs(stable);
  return null;
};

/**
 * A page's title row: where the page is, what it is called and what it is
 * for, with its actions to the right. The page's only `<h1>`.
 */
export const PageHeader = ({
  title,
  description,
  actions,
  breadcrumbs,
  context,
  badge,
  className,
}: PageHeaderProps) => {
  return (
    <header
      data-slot="page-header"
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between',
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        {/* Only with a trail: a header without one leaves the page's own. */}
        {breadcrumbs?.length ? <PageTrail items={breadcrumbs} /> : null}
        {context ? (
          <div
            data-slot="page-header-context"
            className="text-sm text-tertiary"
          >
            {context}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="mb-0 text-2xl font-semibold">{title}</h1>
          {badge}
        </div>
        {description ? (
          <div className="max-w-180 text-sm text-quaternary">{description}</div>
        ) : null}
      </div>
      {actions ? (
        <div
          data-slot="page-header-actions"
          className="flex flex-wrap items-center gap-3 sm:min-h-8 sm:shrink-0 sm:flex-nowrap"
        >
          {actions}
        </div>
      ) : null}
    </header>
  );
};
