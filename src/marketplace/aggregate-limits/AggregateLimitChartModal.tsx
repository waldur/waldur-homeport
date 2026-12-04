import React from 'react';
import { ComponentsUsageStats } from 'waldur-js-client';

import { useBreakpointDown } from 'waldur-ui';

import { EChart } from '@/core/EChart';
import { ModalDialog } from '@/modal/ModalDialog';

import { useAggregateLimitChart } from './utils';

interface AggregateLimitChartModalProps {
  resolve: {
    data: ComponentsUsageStats;
    isMonthly: boolean;
    title: string;
  };
}

export const AggregateLimitChartModal: React.FC<
  AggregateLimitChartModalProps
> = ({ resolve: { data, isMonthly, title } }) => {
  const isPhone = useBreakpointDown('md');
  // no limit
  const { options } = useAggregateLimitChart(data, isMonthly, 0, isPhone);

  if (!options) {
    return null;
  }

  return (
    <ModalDialog title={title}>
      <div className="h-[400px] w-full">
        <EChart options={options} exportTitle={title} />
      </div>
    </ModalDialog>
  );
};
