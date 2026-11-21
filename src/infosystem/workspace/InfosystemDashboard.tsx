import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  Infosystem,
  infosystemsAnalysisRetrieve,
  infosystemsEstimate,
} from 'waldur-js-client';

import { StatCardGrid } from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';

import { ANALYSIS_QUERY_KEY } from '../hooks';
import { getKindLabel } from '../utils';

import { useCurrentInfosystem } from './useCurrentInfosystem';

export const CURRENT_COST_QUERY_KEY = 'InfosystemCurrentCost';

/** "2 bound, 1 planned", for the components card. */
export const formatKindCounts = (kinds: string[]) => {
  const counts = new Map<string, number>();
  kinds.forEach((kind) => counts.set(kind, (counts.get(kind) || 0) + 1));
  return ['bound', 'planned', 'external']
    .filter((kind) => counts.has(kind))
    .map((kind) =>
      translate('{count} {kind}', {
        count: counts.get(kind),
        kind: getKindLabel(kind).toLowerCase(),
      }),
    )
    .join(', ');
};

const DashboardCards: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const params = { infosystem_uuid: infosystem.uuid };
  const concealed = isFeatureVisible(MarketplaceFeatures.conceal_prices);
  const analysis = useQuery({
    queryKey: [ANALYSIS_QUERY_KEY, infosystem.uuid],
    queryFn: () =>
      infosystemsAnalysisRetrieve({ path: { uuid: infosystem.uuid } }).then(
        (response) => response.data,
      ),
  });
  // An estimate with no changes prices the infosystem as it stands.
  const cost = useQuery({
    queryKey: [CURRENT_COST_QUERY_KEY, infosystem.uuid],
    queryFn: () =>
      infosystemsEstimate({
        path: { uuid: infosystem.uuid },
        body: { changes: [] },
      }).then((response) => response.data),
    enabled: !concealed,
  });

  const loading = translate('Loading...');
  const unknown = translate('Unknown');
  const data = analysis.data;
  const fromAnalysis = (value: () => string | number) =>
    analysis.isLoading ? loading : data ? value() : unknown;

  const costValue = concealed
    ? translate('Hidden')
    : cost.isLoading
      ? loading
      : cost.data
        ? defaultCurrency(cost.data.infosystem_current_monthly)
        : unknown;
  const costFooter = concealed
    ? translate('Prices are hidden on this portal.')
    : cost.data?.not_estimated.length
      ? translate('Known costs only: usage-based components are not included.')
      : translate('Per month, for the resources bound now.');

  return (
    <StatCardGrid
      stats={[
        {
          label: translate('Current monthly cost'),
          value: costValue,
          footer: costFooter,
          link: {
            to: 'infosystem.plan',
            params,
            label: translate('Plan a change'),
          },
        },
        {
          label: translate('Components'),
          value: fromAnalysis(() => data.components.length),
          footer: data
            ? formatKindCounts(data.components.map((c) => c.kind))
            : '',
          link: { to: 'infosystem.components', params },
        },
        {
          label: translate('Live bindings'),
          value: fromAnalysis(() =>
            data.components.reduce((sum, c) => sum + c.count, 0),
          ),
          footer: translate('Resources and objects bound now.'),
          link: { to: 'infosystem.components', params },
        },
        {
          label: translate('Sites spanned'),
          value: fromAnalysis(() => data.sites.length),
          footer: data?.sites.join(', '),
          link: { to: 'infosystem.resilience', params },
        },
        {
          label: translate('Single points of failure'),
          value: fromAnalysis(() => data.single_points_of_failure.length),
          tone: data
            ? data.single_points_of_failure.length
              ? 'danger'
              : 'success'
            : undefined,
          footer: data?.single_points_of_failure.join(', '),
          link: { to: 'infosystem.resilience', params },
        },
        {
          label: translate('Availability'),
          value: fromAnalysis(() =>
            data.availability.status === 'unknown'
              ? translate('Unknown')
              : data.availability.status,
          ),
          footer: data?.availability.missing_promises.length
            ? translate('No promise from: {offerings}', {
                offerings: data.availability.missing_promises.join(', '),
              })
            : undefined,
          link: { to: 'infosystem.resilience', params },
        },
      ]}
    />
  );
};

export const InfosystemDashboard: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  return infosystem ? <DashboardCards infosystem={infosystem} /> : null;
};
