import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  Estimate,
  Infosystem,
  infosystemsAnalysisRetrieve,
} from 'waldur-js-client';

import { StatCardGrid } from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';

import { ANALYSIS_QUERY_KEY, useCurrentCost } from '../hooks';
import {
  countVisibleBindings,
  getHiddenComponentsNote,
  getKindLabel,
} from '../utils';

import { useCurrentInfosystem } from './useCurrentInfosystem';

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

const getCostValue = (
  cost: ReturnType<typeof useCurrentCost>,
  concealed: boolean,
) => {
  if (concealed) return translate('Hidden');
  if (cost.isLoading) return translate('Loading...');
  if (!cost.data) return translate('Unknown');
  // Null for a project member while some of the bound resources are in
  // projects they have no role in.
  return cost.data.infosystem_current_monthly === null
    ? translate('Not shown')
    : defaultCurrency(cost.data.infosystem_current_monthly);
};

const getCostFooter = (data: Estimate | undefined, concealed: boolean) => {
  if (concealed) return translate('Prices are hidden on this portal.');
  if (data && data.infosystem_current_monthly === null) {
    return translate(
      'Some of its resources are in projects you have no role in.',
    );
  }
  if (data?.not_estimated.length) {
    return translate(
      'Known costs only: usage-based components are not included.',
    );
  }
  return translate('Per month, for the resources bound now.');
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
  const cost = useCurrentCost(infosystem.uuid);

  const loading = translate('Loading...');
  const unknown = translate('Unknown');
  const data = analysis.data;
  const fromAnalysis = (value: () => string | number) =>
    analysis.isLoading ? loading : data ? value() : unknown;
  // The analysis is narrowed for a project member: components reaching
  // outside their projects are named only, and the bindings, sites, single
  // points of failure and availability below leave them out.
  const hiddenNote = data
    ? getHiddenComponentsNote(
        data.components.filter((c) => c.details_hidden).length,
      )
    : null;
  const withNote = (footer: string | undefined) =>
    [footer, hiddenNote].filter(Boolean).join(' ');

  // Refused (403): the user is shown no costs of this infosystem.
  const costCard = cost.refusal
    ? null
    : {
        label: translate('Current monthly cost'),
        value: getCostValue(cost, concealed),
        footer: getCostFooter(cost.data, concealed),
        link: {
          to: 'infosystem.plan',
          params,
          label: translate('Plan a change'),
        },
      };

  return (
    <StatCardGrid
      stats={[
        ...(costCard ? [costCard] : []),
        {
          label: translate('Components'),
          value: fromAnalysis(() => data.components.length),
          footer: data
            ? withNote(formatKindCounts(data.components.map((c) => c.kind)))
            : '',
          link: { to: 'infosystem.components', params },
        },
        {
          label: translate('Live bindings'),
          value: fromAnalysis(() => countVisibleBindings(data.components)),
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
