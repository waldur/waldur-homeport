import { forwardRef, HTMLAttributes } from 'react';
import { cn } from 'waldur-ui';

export type PageProps = HTMLAttributes<HTMLDivElement>;

/**
 * A page's column inside the app frame: the header, then its sections, a
 * fixed gap apart. Fills the content area's height, so a page's own empty or
 * loading state can centre in it.
 */
export const Page = forwardRef<HTMLDivElement, PageProps>(function Page(
  { className, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      data-slot="page"
      className={cn('flex w-full flex-1 flex-col gap-6 p-4 lg:p-8', className)}
      {...props}
    />
  );
});
