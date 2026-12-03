import { DateTime } from 'luxon';
import { useMemo } from 'react';

import { ENV } from '@/core/config';
import { Project } from '@/workspace/types';

export interface OrderStartDatePluginOptions {
  is_order_start_date_required?: boolean;
}

/**
 * Whether orders for new resources of this offering must carry a start date.
 * The offering option counts only while the deployment allows start dates,
 * as the API enforces it only then.
 */
export const isOrderStartDateRequired = (offering?: {
  plugin_options?: OrderStartDatePluginOptions | object;
}): boolean =>
  Boolean(
    ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE &&
    (offering?.plugin_options as OrderStartDatePluginOptions | undefined)
      ?.is_order_start_date_required,
  );

export const getOrderStartDateBounds = (
  project: Pick<Project, 'start_date' | 'end_date'> | undefined,
  isRequired = false,
  now: DateTime = DateTime.local(),
) => {
  // An optional start date is only worth setting for a later day: without
  // one, the order is processed right away. A required one must also allow
  // today, or nobody could order a resource for immediate use.
  const earliest = isRequired ? now.startOf('day') : now.plus({ days: 1 });

  // If the project has a later start date, that becomes the earliest one.
  let minDate = earliest;
  if (project?.start_date) {
    const projectStartDate = DateTime.fromISO(project.start_date);
    if (projectStartDate.isValid && projectStartDate > earliest) {
      minDate = projectStartDate;
    }
  }

  // The latest possible start date is the project's end date, if it is set.
  const maxDate = project?.end_date
    ? DateTime.fromISO(project.end_date)
    : undefined;

  return {
    minDate: minDate.toISODate(),
    maxDate: maxDate?.toISODate(),
    isClearable: !isRequired,
  };
};

export const useOrderStartDateBounds = (
  project: Pick<Project, 'start_date' | 'end_date'> | undefined,
  isRequired = false,
) =>
  useMemo(
    () => getOrderStartDateBounds(project, isRequired),
    [project, isRequired],
  );
