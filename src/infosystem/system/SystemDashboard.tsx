import { useQueries, useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  Infosystem,
  InfosystemEnvironmentSummary,
  infosystemEnvironmentsAnalysisRetrieve,
  infosystemEnvironmentsDrPolicyRetrieve,
} from 'waldur-js-client';

import {
  DR_QUERY_KEY,
  getResilienceStats,
  LastValidationBadge,
  ProtectionStatusBadge,
} from 'waldur-infosystem';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  NoResult,
  PropertyItem,
  PropertyList,
  StatCardGrid,
  StatCardGridItem,
} from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';

import { isCostsAppOffered, isResilienceAppOffered } from '../appAccess';
import { EnvironmentKindBadge, getKindLabel } from '../environments';
import {
  isCostEstimationVisible,
  isDisasterRecoveryVisible,
  isResilienceVisible,
} from '../features';
import { ANALYSIS_QUERY_KEY } from '../hooks';
import { InfosystemStateBadge } from '../InfosystemsTable';

import { EnvironmentCost, environmentCostQuery } from './costs';
import { useCurrentSystem } from './SystemContainer';
import { useAddEnvironment } from './SystemEnvironments';

const getMonthly = (cost: EnvironmentCost | undefined) =>
  cost ? (cost.withPlanned ?? cost.current) : null;

const CostValue: FC<{
  cost: EnvironmentCost | undefined;
  isLoading: boolean;
}> = ({ cost, isLoading }) => {
  if (isLoading) return <>{translate('Loading...')}</>;
  const monthly = getMonthly(cost);
  if (monthly === null) return <>{translate('Not shown')}</>;
  const notes = [
    cost.planned > 0 && !cost.plannedUnpriced
      ? translate('{count} planned included', { count: cost.planned })
      : null,
    cost.plannedUnpriced ? translate('planned components not priced') : null,
    cost.partial ? translate('usage not included') : null,
  ].filter(Boolean);
  return (
    <span>
      {defaultCurrency(monthly)}
      {notes.length > 0 && (
        <span className="text-xs text-tertiary"> · {notes.join(' · ')}</span>
      )}
    </span>
  );
};

/** The DR rows of an environment: how fresh its backup is, its last validation. */
const ProtectionItems: FC<{ environment: InfosystemEnvironmentSummary }> = ({
  environment,
}) => {
  const policy = useQuery({
    queryKey: [DR_QUERY_KEY, 'policy', environment.uuid],
    queryFn: () =>
      infosystemEnvironmentsDrPolicyRetrieve({
        path: { uuid: environment.uuid },
      }).then((response) => response.data),
  });
  if (policy.isLoading) {
    return (
      <PropertyItem
        label={translate('Protection')}
        value={translate('Loading...')}
      />
    );
  }
  // The API answers the defaults until a policy is saved.
  if (!policy.data?.created) {
    return (
      <PropertyItem
        label={translate('Protection')}
        value={
          isResilienceAppOffered() ? (
            <Link
              state="infosystem.dr"
              params={{ infosystem_uuid: environment.uuid }}
              label={translate('Not protected')}
            />
          ) : (
            translate('Not protected')
          )
        }
      />
    );
  }
  return (
    <>
      <PropertyItem
        label={translate('Protection')}
        value={<ProtectionStatusBadge policy={policy.data} />}
      />
      <PropertyItem
        label={translate('Validation')}
        value={<LastValidationBadge policy={policy.data} />}
      />
    </>
  );
};

const EnvironmentCard: FC<{ environment: InfosystemEnvironmentSummary }> = ({
  environment,
}) => {
  const showCost = isCostEstimationVisible();
  const cost = useQuery({
    ...environmentCostQuery(environment),
    enabled: showCost,
  });
  return (
    <Card bordered>
      <CardHeader>
        <CardTitle as="div" className="mb-0 flex items-center flex-wrap gap-2">
          <Link
            state="infosystem.dashboard"
            params={{ infosystem_uuid: environment.uuid }}
            label={environment.name}
          />
          <EnvironmentKindBadge kind={environment.kind} />
          <InfosystemStateBadge state={environment.state} />
        </CardTitle>
      </CardHeader>
      <CardContent>
        <PropertyList variant="summary">
          <PropertyItem
            label={translate('Project')}
            value={environment.project_name || translate('Whole organization')}
          />
          <PropertyItem
            label={translate('Components')}
            value={propVal.count(environment.components_count)}
          />
          {showCost && !cost.error && (
            <PropertyItem
              label={translate('Per month')}
              value={<CostValue cost={cost.data} isLoading={cost.isLoading} />}
            />
          )}
          {isDisasterRecoveryVisible() && (
            <ProtectionItems environment={environment} />
          )}
        </PropertyList>
      </CardContent>
    </Card>
  );
};

/** The figures of the whole system: its cost, environments and components. */
const useSystemStats = (infosystem: Infosystem): StatCardGridItem[] => {
  const environments = infosystem.environments || [];
  const showCost = isCostEstimationVisible();
  const costs = useQueries({
    queries: environments.map((environment) => ({
      ...environmentCostQuery(environment),
      enabled: showCost,
    })),
  });
  const params = { uuid: infosystem.uuid };
  const stats: StatCardGridItem[] = [];
  // Only environments whose cost the user is shown count; one refused is
  // left out of the sum, and said so.
  const shown = costs
    .map((query, index) => ({
      environment: environments[index],
      monthly: getMonthly(query.data),
      query,
    }))
    .filter((item) => item.monthly !== null && !item.query.error);
  if (showCost && environments.length) {
    const loading = costs.some((query) => query.isLoading);
    stats.push({
      label: translate('Monthly cost'),
      value: loading
        ? translate('Loading...')
        : shown.length
          ? defaultCurrency(shown.reduce((sum, item) => sum + item.monthly, 0))
          : translate('Not shown'),
      footer: loading
        ? undefined
        : [
            shown
              .map(
                (item) =>
                  `${getKindLabel(item.environment.kind)} ${defaultCurrency(item.monthly)}`,
              )
              .join(' · '),
            shown.length < environments.length
              ? translate('Some environments are not shown.')
              : null,
          ]
            .filter(Boolean)
            .join(' '),
      link: isCostsAppOffered()
        ? {
            to: 'infosystems-calculator',
            params: { customer: infosystem.customer },
            label: translate('Price calculator'),
          }
        : undefined,
    });
  }
  stats.push(
    {
      label: translate('Environments'),
      value: environments.length,
      footer: environments
        .map((environment) => getKindLabel(environment.kind))
        .join(', '),
      link: { to: 'infosystem-system.environments', params },
    },
    {
      label: translate('Components'),
      value: environments.reduce(
        (sum, environment) => sum + environment.components_count,
        0,
      ),
      footer: translate('In all environments.'),
    },
  );
  return stats;
};

/** Production's resilience, as its own Resilience tab shows it. */
const ProductionResilience: FC<{
  production: InfosystemEnvironmentSummary;
}> = ({ production }) => {
  const analysis = useQuery({
    queryKey: [ANALYSIS_QUERY_KEY, production.uuid],
    queryFn: () =>
      infosystemEnvironmentsAnalysisRetrieve({
        path: { uuid: production.uuid },
      }).then((response) => response.data),
  });
  if (!analysis.data || analysis.data.components.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h4 className="mb-0">{translate('Production resilience')}</h4>
      <StatCardGrid
        stats={getResilienceStats(
          analysis.data,
          isResilienceAppOffered()
            ? {
                to: 'infosystem.resilience',
                params: { infosystem_uuid: production.uuid },
              }
            : undefined,
        )}
      />
    </section>
  );
};

const Dashboard: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const stats = useSystemStats(infosystem);
  const add = useAddEnvironment(infosystem);
  const environments = infosystem.environments || [];
  const production = environments.find(
    (environment) => environment.kind === 'production',
  );
  if (!environments.length) {
    return (
      <Card bordered>
        <CardContent>
          <NoResult
            title={translate('No environments yet')}
            message={translate(
              'Add production, staging or test, empty, from a template or as a copy of another.',
            )}
            buttonTitle={translate('Add environment')}
            callback={add}
            noAction={!add}
          />
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <StatCardGrid stats={stats} spaceless />
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {environments.map((environment) => (
          <EnvironmentCard key={environment.uuid} environment={environment} />
        ))}
      </div>
      {production && isResilienceVisible() && (
        <ProductionResilience production={production} />
      )}
    </div>
  );
};

/** The infosystem at a glance: what it costs, each environment, production's resilience. */
export const SystemDashboard: FC = () => {
  const { data } = useCurrentSystem();
  return data ? <Dashboard infosystem={data} /> : null;
};
