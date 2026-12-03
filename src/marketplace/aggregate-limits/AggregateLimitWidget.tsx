import { EyeIcon } from '@phosphor-icons/react';
import { useCallback, useMemo } from 'react';
import { ComponentsUsageStats } from 'waldur-js-client';
import { Project } from 'waldur-js-client';

import { BaseButton, HelpIcon } from 'waldur-ui';

import { EChart } from '@/core/EChart';
import { lazyComponent } from '@/core/lazyComponent';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { WidgetCard } from '@/dashboard/WidgetCard';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { Customer } from '@/workspace/types';

import { useAggregateLimitChart } from './utils';

interface AggregateLimitWidgetProps {
  project?: Project;
  customer?: Customer;
  data: ComponentsUsageStats;
  isLoading: boolean;
  refetch(): void;
  error: any;
  type?: 'monthly' | 'all';
  /** Usage includes terminated resources, reported in a separate series. */
  includeTerminated?: boolean;
}

const AggregateLimitDetailsDialog = lazyComponent(() =>
  import('./AggregateLimitDetailsDialog').then((module) => ({
    default: module.AggregateLimitDetailsDialog,
  })),
);

const AggregateLimitChartModal = lazyComponent(() =>
  import('./AggregateLimitChartModal').then((module) => ({
    default: module.AggregateLimitChartModal,
  })),
);

export const AggregateLimitWidget = ({
  project,
  customer,
  data,
  isLoading,
  error,
  refetch,
  type = 'all',
  includeTerminated,
}: AggregateLimitWidgetProps) => {
  const { openDialog } = useModal();
  const isProject = !!project;
  const isMonthly = type === 'monthly';

  // Limit to 6 components for the dashboard view
  const { options } = useAggregateLimitChart(
    data || { components: [] },
    isMonthly,
    6,
  );

  // On a narrow card the category labels have no room side by side:
  // rotate them and cut long names (the tooltip shows the full one).
  const responsiveOptions = useMemo(
    () =>
      options && {
        baseOption: options,
        media: [
          {
            query: { maxWidth: 480 },
            option: {
              xAxis: {
                axisLabel: { rotate: 45, overflow: 'truncate', width: 56 },
              },
            },
          },
        ],
      },
    [options],
  );

  const viewDetails = useCallback(
    () =>
      isProject
        ? openDialog(AggregateLimitDetailsDialog, {
            resolve: {
              project,
              components: data?.components,
              includeTerminated,
            },
            size: 'lg',
          })
        : openDialog(AggregateLimitDetailsDialog, {
            resolve: {
              customer,
              components: data?.components,
              includeTerminated,
            },
            size: 'lg',
          }),
    [project, customer, data, isProject, includeTerminated],
  );

  const viewAllComponents = useCallback(
    () =>
      openDialog(AggregateLimitChartModal, {
        resolve: {
          data,
          isMonthly,
          title:
            type === 'monthly'
              ? translate("Current month's usage")
              : translate('Aggregate usage and limits'),
        },
        size: 'xl',
      }),
    [data, isMonthly, type],
  );

  if (isLoading) {
    return <LoadingSpinner />;
  } else if (error) {
    return (
      <LoadingErred
        loadData={refetch}
        message={
          isProject
            ? translate('Unable to load aggregate limits for this project')
            : translate('Unable to load aggregate limits for this customer')
        }
      />
    );
  }

  const components = data?.components;
  const title =
    type === 'monthly'
      ? translate("Current month's usage")
      : translate('Aggregate usage and limits');

  const TitleWithTip = () => (
    <>
      {title}{' '}
      <HelpIcon
        label={translate('You are viewing the chart in log scale mode.')}
      />
    </>
  );

  if (!components?.length || !options) {
    return null;
  }

  const showViewAllButton = components.length > 6;
  const actions = [
    {
      label: translate('Details'),
      icon: <EyeIcon weight="bold" />,
      callback: viewDetails,
    },
  ];

  const cardAction = () => {
    if (showViewAllButton) {
      return (
        <BaseButton
          onClick={viewAllComponents}
          label={translate('View all')}
          variant="text-primary"
          className="py-0"
          size="sm"
        />
      );
    }
    return null;
  };

  return (
    <WidgetCard
      cardTitle={<TitleWithTip />}
      className="h-full"
      actions={actions}
      cardAction={cardAction()}
    >
      <EChart options={responsiveOptions} />
    </WidgetCard>
  );
};
