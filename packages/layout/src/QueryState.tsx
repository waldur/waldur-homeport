import { ArrowClockwiseIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, cn, LoadingSpinner, NoResult } from 'waldur-ui';

/** The parts of a react-query result `QueryState` reads. */
export interface QueryStateQuery {
  isLoading: boolean;
  isError: boolean;
  refetch: () => unknown;
}

export interface QueryStateProps {
  query: QueryStateQuery;
  /** What could not be loaded: "Could not load your projects". */
  errorTitle: string;
  /** Under the error title; "Check your connection and try again." by
   * default. */
  errorMessage?: ReactNode;
  /** Whether the query came back with nothing to show. */
  isEmpty?: boolean;
  /** Shown instead of the content when `isEmpty`: an `EmptyState`, or a
   * card holding one. */
  empty?: ReactNode;
  /**
   * `fill`: the states centre in the space they are given (the whole
   * content area, before an app has its project). `inline` (default):
   * they sit where the content would.
   */
  placement?: 'inline' | 'fill';
  /** The content, when the query is neither loading, failed nor empty. A
   * function is only called then, so it may read what `isEmpty` checked
   * without checking again. It runs inside QueryState's render: it must not
   * call hooks itself, only render components that do. */
  children: ReactNode | (() => ReactNode);
}

/**
 * What a page, or a part of it, shows while its data loads, when it fails
 * to (with a retry), or when there is none; its content otherwise.
 */
export const QueryState = ({
  query,
  errorTitle,
  errorMessage,
  isEmpty = false,
  empty = null,
  placement = 'inline',
  children,
}: QueryStateProps) => {
  const fill = placement === 'fill';
  if (query.isLoading) {
    return (
      <div
        data-slot="query-state"
        data-state="loading"
        className={cn('flex justify-center', fill && 'flex-1 items-center p-8')}
      >
        <LoadingSpinner className="size-7 text-brand" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div
        data-slot="query-state"
        data-state="error"
        className={cn(fill && 'p-6')}
      >
        {/* The table's error state (`ErrorView`): its icon and Reload
            button, with the caller's title and a retry of the query. */}
        <NoResult
          icon={<WarningCircleIcon weight="bold" size={24} />}
          title={errorTitle}
          message={
            errorMessage ?? translate('Check your connection and try again.')
          }
          actions={
            <BaseButton
              variant="tertiary"
              size="lg"
              iconNode={<ArrowClockwiseIcon weight="bold" />}
              label={translate('Reload')}
              onClick={() => {
                query.refetch();
              }}
            />
          }
        />
      </div>
    );
  }
  if (isEmpty) {
    return fill ? (
      <div data-slot="query-state" data-state="empty" className="p-6">
        {empty}
      </div>
    ) : (
      <>{empty}</>
    );
  }
  return <>{typeof children === 'function' ? children() : children}</>;
};
