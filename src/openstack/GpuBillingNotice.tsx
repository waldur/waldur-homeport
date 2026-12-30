import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  marketplaceOpenstackOfferingPciAliasesRetrieve,
  ProviderOfferingDetails,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { UI_STALE_TIME } from '@/core/constants';
import { translate } from '@/i18n';

import { TENANT_TYPE } from './constants';
import { getGpuBillingGaps, GpuBillingGap, GpuPlan } from './gpuBillingGaps';

const getGapText = ({ model, problem, plans }: GpuBillingGap) => {
  switch (problem) {
    case 'no-component':
      return translate(
        '{model} has no component. Add a usage-based component with {model} as its internal name.',
        { model },
      );
    case 'not-usage-based':
      return translate(
        'The component {model} is not usage-based, so its hours are not charged.',
        { model },
      );
    case 'no-price':
      return translate('{model} has no price on: {plans}.', {
        model,
        plans: plans.join(', '),
      });
  }
};

interface GpuBillingNoticeProps {
  offering: Pick<
    ProviderOfferingDetails,
    'uuid' | 'type' | 'plugin_options' | 'components' | 'plans'
  >;
  /** The plans as just loaded, where they are fresher than the offering's. */
  plans?: GpuPlan[];
}

/** Lists the GPUs customers can use without being charged for them. */
export const GpuBillingNotice: FC<GpuBillingNoticeProps> = ({
  offering,
  plans = offering.plans ?? [],
}) => {
  const { data: models } = useQuery({
    queryKey: ['offering-pci-aliases', offering.uuid],
    queryFn: () =>
      marketplaceOpenstackOfferingPciAliasesRetrieve({
        path: { uuid: offering.uuid },
      }).then((response) => response.data.pci_aliases),
    enabled:
      offering.type === TENANT_TYPE &&
      Boolean(offering.plugin_options?.bill_flavor_gpus),
    staleTime: UI_STALE_TIME,
  });
  const gaps = getGpuBillingGaps(
    models ?? [],
    offering.components ?? [],
    plans,
  );
  if (!offering.plugin_options?.bill_flavor_gpus || !gaps.length) {
    return null;
  }
  return (
    <AlertItem
      type="floating"
      variant="warning"
      className="mb-4"
      title={translate('Some GPUs are not charged for')}
      body={
        <ul className="mb-0">
          {gaps.map((gap) => (
            <li key={gap.model}>{getGapText(gap)}</li>
          ))}
        </ul>
      }
    />
  );
};
