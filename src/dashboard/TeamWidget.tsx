import { PlusIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';

import { BaseButton, useBreakpointDown } from 'waldur-ui';

import { UI_STALE_TIME } from '@/core/constants';
import { EChart } from '@/core/EChart';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { SymbolsGroup } from '@/customer/dashboard/SymbolsGroup';
import { formatJsxTemplate, translate } from '@/i18n';
import { ChangesAmountBadge } from '@/marketplace/service-providers/dashboard/ChangesAmountBadge';

import { Chart } from './types';
import { WidgetCard } from './WidgetCard';

interface TeamWidgetProps {
  api: () => Promise<{
    options: any[];
    totalItems: number;
  }>;
  chartData?: { chart: Chart; options };
  showChart?: boolean;
  scope: { url?: string; uuid?: string };
  onBadgeClick?(): void;
  onAddClick?(): void;
  showAdd?: boolean;
  loadingAdd?: boolean;
  className?: string;
  nameKey?: string;
  emailKey?: string;
  imageKey?: string;
}

export const TeamWidget: FC<TeamWidgetProps> = ({
  api,
  chartData,
  showChart,
  scope,
  onBadgeClick,
  onAddClick,
  showAdd = true,
  loadingAdd,
  className,
  nameKey,
  emailKey,
  imageKey,
}) => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['TeamWidget', scope?.uuid],
    queryFn: api,
    staleTime: UI_STALE_TIME,
  });

  const count = data?.totalItems ?? 0;

  // On a phone the line is too short for a dot per day: they merge into a
  // row of beads, so draw the line alone.
  const isPhone = useBreakpointDown('md');
  const chartOptions = useMemo(
    () =>
      isPhone && chartData?.options
        ? {
            ...chartData.options,
            series: chartData.options.series.map((s) => ({
              ...s,
              showSymbol: false,
            })),
          }
        : chartData?.options,
    [isPhone, chartData],
  );

  return (
    <WidgetCard
      className={className}
      cardTitle={translate('Team')}
      title={
        count == 0
          ? translate('No members')
          : count === 1
            ? translate('1 member')
            : translate('{count} members', { count })
      }
      meta={
        chartData?.chart?.changes
          ? translate(
              '{changes} vs last month',
              {
                changes: (
                  <ChangesAmountBadge
                    changes={chartData.chart.changes}
                    showOnInfinity
                    showOnZero
                  />
                ),
              },
              formatJsxTemplate,
            )
          : null
      }
      right={
        <div className="flex-none flex items-center gap-1.5">
          {isLoading ? (
            <LoadingSpinner />
          ) : error ? (
            <LoadingErred
              loadData={refetch}
              message={translate('Unable to load users')}
            />
          ) : data.options.length ? (
            <SymbolsGroup
              items={data.options}
              max={5}
              onClick={onBadgeClick}
              size={isPhone ? 32 : 40}
              length={data.totalItems}
              nameKey={nameKey}
              emailKey={emailKey}
              imageKey={imageKey}
            />
          ) : null}
          {showAdd &&
            (loadingAdd ? (
              <LoadingSpinner />
            ) : (
              <BaseButton
                iconNode={<PlusIcon size={16} weight="bold" />}
                tooltip={translate('Add user')}
                variant="tertiary"
                className="border-dashed size-8 md:size-10 rounded-full"
                onClick={onAddClick}
                size="lg"
              />
            ))}
        </div>
      }
    >
      {showChart && Boolean(chartData) && (
        <EChart options={chartOptions} height={isPhone ? '40px' : '64px'} />
      )}
    </WidgetCard>
  );
};
