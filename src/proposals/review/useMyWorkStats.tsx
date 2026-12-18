import {
  HourglassMediumIcon,
  ListChecksIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { MyTaskDueEnum } from 'waldur-js-client';

import { StatCardGridItem } from 'waldur-ui';

import { translate } from '@/i18n';
import { MyTaskDueOptions } from '@/table/generated/ProposalMyTasksFilter';
import { useFilteredNavigation } from '@/table/useFilteredNavigation';

import { MY_TASKS_TABLE } from './myTasksTable';
import { useMyTasksSummary } from './useMyTasksCount';

/**
 * The user's workflow tasks for the dashboard's row of counts: how many
 * wait, how many are overdue and how many are due soon. Each opens My tasks
 * on exactly the tasks it counts. A count of nothing is left out.
 */
export const useMyWorkStats = (): StatCardGridItem[] => {
  const summary = useMyTasksSummary();
  const goToFiltered = useFilteredNavigation();

  if (!summary?.total) {
    return [];
  }

  const open = (due: MyTaskDueEnum | null) => () =>
    goToFiltered('reviews-tasks', MY_TASKS_TABLE, {
      due: MyTaskDueOptions.find((option) => option.value === due) ?? null,
    });

  return [
    {
      label: translate('Tasks waiting for you'),
      value: summary.total,
      icon: <ListChecksIcon weight="bold" />,
      onClick: open(null),
    },
    summary.overdue > 0 && {
      label: translate('Overdue tasks'),
      value: summary.overdue,
      icon: <WarningCircleIcon weight="bold" />,
      onClick: open('overdue'),
    },
    summary.due_soon > 0 && {
      label: translate('Tasks due soon'),
      value: summary.due_soon,
      icon: <HourglassMediumIcon weight="bold" />,
      onClick: open('due_soon'),
    },
  ].filter(Boolean);
};
