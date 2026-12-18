import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  Estimate,
  InfosystemEnvironment,
  infosystemEnvironmentsAnalysisRetrieve,
} from 'waldur-js-client';

import { getResilienceStats } from 'waldur-infosystem';
import {
  BaseButton,
  Card,
  CardContent,
  NoResult,
  StatCardGrid,
  StatCardGridItem,
} from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';

import { isCostsAppOffered, isResilienceAppOffered } from '../appAccess';
import { isCostEstimationVisible, isResilienceVisible } from '../features';
import {
  ANALYSIS_QUERY_KEY,
  useCanManageInfosystems,
  useCurrentCost,
} from '../hooks';
import { useDiscoverComponents } from '../InfosystemActions';
import {
  countVisibleBindings,
  getHiddenComponentsNote,
  getKindLabel,
} from '../utils';

import { useCurrentInfosystem } from './useCurrentInfosystem';

/** "2 bound, 1 planned, 1 shared", for the components card. */
export const formatKindCounts = (kinds: string[]) => {
  const counts = new Map<string, number>();
  kinds.forEach((kind) => counts.set(kind, (counts.get(kind) || 0) + 1));
  return ['bound', 'planned', 'external', 'reference']
    .filter((kind) => counts.has(kind))
    .map((kind) =>
      translate('{count} {kind}', {
        count: counts.get(kind),
        kind: getKindLabel(kind).toLowerCase(),
      }),
    )
    .join(', ');
};

const getCostValue = (cost: ReturnType<typeof useCurrentCost>) => {
  if (cost.isLoading) return translate('Loading...');
  if (!cost.data) return translate('Unknown');
  // Null for a project member while some of the bound resources are in
  // projects they have no role in.
  return cost.data.environment_current_monthly === null
    ? translate('Not shown')
    : defaultCurrency(cost.data.environment_current_monthly);
};

const getCostFooter = (data: Estimate | undefined) => {
  if (data && data.environment_current_monthly === null) {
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

/** A new infosystem has nothing to show yet: where its components come from. */
const NoComponents: FC<{
  infosystem: InfosystemEnvironment;
  refetch(): void;
}> = ({ infosystem, refetch }) => {
  const discover = useDiscoverComponents();
  const canManage = useCanManageInfosystems(
    infosystem.customer,
    infosystem.uuid,
  );
  return (
    <Card bordered>
      <CardContent>
        <NoResult
          title={translate('No components yet')}
          message={
            canManage
              ? translate(
                  'Pick the virtual machines, volumes and other resources the infosystem is made of: they are grouped into components, and the connections between them are detected from their security groups.',
                )
              : translate('An owner or manager of the organization adds them.')
          }
          noAction={!canManage}
          actions={
            canManage ? (
              <BaseButton
                variant="primary"
                iconNode={<MagnifyingGlassIcon weight="bold" />}
                label={translate('Discover components')}
                onClick={() => discover(infosystem, refetch)}
              />
            ) : undefined
          }
        />
      </CardContent>
    </Card>
  );
};

const DashboardCards: FC<{
  infosystem: InfosystemEnvironment;
  refetch(): void;
}> = ({ infosystem, refetch }) => {
  const params = { infosystem_uuid: infosystem.uuid };
  // Each module's cards show only while the module is enabled: without the
  // resilience analysis, the components are counted from the infosystem.
  const showResilience = isResilienceVisible();
  const showCost = isCostEstimationVisible();
  const analysis = useQuery({
    queryKey: [ANALYSIS_QUERY_KEY, infosystem.uuid],
    queryFn: () =>
      infosystemEnvironmentsAnalysisRetrieve({
        path: { uuid: infosystem.uuid },
      }).then((response) => response.data),
    enabled: showResilience,
  });
  const cost = useCurrentCost(infosystem.uuid, showCost);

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
  const costCard =
    !showCost || cost.refusal
      ? null
      : {
          label: translate('Current monthly cost'),
          value: getCostValue(cost),
          footer: getCostFooter(cost.data),
          link: isCostsAppOffered()
            ? {
                to: 'infosystem.plan',
                params,
                label: translate('Plan a change'),
              }
            : undefined,
        };

  // The same figures as the Resilience tab, which each of them opens.
  // Only while the Resilience and DR app is offered to the user.
  const resilienceLink = isResilienceAppOffered()
    ? { to: 'infosystem.resilience', params }
    : undefined;
  const resilience: StatCardGridItem[] = !showResilience
    ? []
    : data
      ? getResilienceStats(data, resilienceLink)
      : [
          translate('Sites spanned'),
          translate('Single points of failure'),
          translate('Availability'),
        ].map((label) => ({
          label,
          value: analysis.isLoading ? loading : unknown,
          link: resilienceLink,
        }));

  // Two rows of up to three: what the infosystem holds and costs, then how
  // resilient it is, as the Resilience tab shows it. Six to one row left
  // each tile too narrow for its names.
  const noComponents = showResilience
    ? data && data.components.length === 0
    : infosystem.components_count === 0;
  if (noComponents) {
    return (
      <NoComponents
        infosystem={infosystem}
        refetch={() => (showResilience ? analysis.refetch() : refetch())}
      />
    );
  }

  const components: StatCardGridItem = showResilience
    ? {
        label: translate('Components'),
        value: fromAnalysis(() => data.components.length),
        footer: data
          ? withNote(formatKindCounts(data.components.map((c) => c.kind)))
          : '',
        link: { to: 'infosystem.components', params },
      }
    : {
        label: translate('Components'),
        value: infosystem.components_count,
        link: { to: 'infosystem.components', params },
      };

  return (
    <>
      <StatCardGrid
        stats={[
          ...(costCard ? [costCard] : []),
          components,
          // Counted from the analysis, as the components' kinds are.
          ...(showResilience
            ? [
                {
                  label: translate('Live bindings'),
                  value: fromAnalysis(() =>
                    countVisibleBindings(data.components),
                  ),
                  footer: translate('Resources and objects bound now.'),
                  link: { to: 'infosystem.components', params },
                },
              ]
            : []),
        ]}
      />
      {resilience.length > 0 && <StatCardGrid stats={resilience} />}
    </>
  );
};

export const InfosystemDashboard: FC = () => {
  const { data: infosystem, refetch } = useCurrentInfosystem();
  return infosystem ? (
    <DashboardCards infosystem={infosystem} refetch={refetch} />
  ) : null;
};
