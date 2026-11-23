import {
  ArrowCounterClockwiseIcon,
  ArrowRightIcon,
  ListChecksIcon,
} from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC } from 'react';
import {
  Estimate,
  EstimateResource,
  Infosystem,
  Suggestion,
} from 'waldur-js-client';

import {
  AlertItem,
  BaseButton,
  Card,
  CardContent,
  EmptyState,
  StatCardGrid,
} from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import { formatChangeCount } from '../plural';
import { getEstimateRefusal } from '../utils';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

import {
  CostsRefused,
  formatMonthOf,
  isPriceConcealed,
  Recalculating,
  ScenarioEffect,
  SharedComponents,
  sumOf,
} from './EstimateParts';
import { countChanges } from './scenario';
import { useScenario } from './ScenarioContext';
import { SuggestionCard } from './SuggestionCard';
import { useScenarioEstimate } from './useScenarioEstimate';
import { useSuggestions } from './useSuggestions';

/** The infosystem's cost before any change: what the suggestions move. */
const CostHeader: FC<{
  estimate: Estimate;
  month: string;
  concealed: boolean;
  onPlan(): void;
}> = ({ estimate, month, concealed, onPlan }) => {
  const own = estimate.infosystem_monthly;
  const current = own ? own.current : sumOf(estimate).current;
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="mb-1">{translate('What could change')}</h4>
            <p className="text-sm text-tertiary mb-0">
              {translate(
                'Suggestions found in how this infosystem is built and priced. Add them to a scenario, or plan a change of your own. Nothing is ordered.',
              )}
            </p>
          </div>
          <BaseButton
            variant="primary"
            label={translate('Plan a change')}
            iconNode={<ArrowRightIcon weight="bold" />}
            iconRight
            onClick={onPlan}
          />
        </div>
        {concealed ? (
          <AlertItem
            variant="info"
            type="floating"
            title={translate('Prices are hidden on this portal.')}
          />
        ) : (
          <StatCardGrid
            size="sm"
            spaceless
            stats={[
              {
                label: own
                  ? translate('Monthly cost of this infosystem')
                  : translate('Monthly cost in your projects'),
                value: defaultCurrency(current),
                footer: translate('Priced for {month}', {
                  month: formatMonthOf(month),
                }),
              },
              estimate.infosystem_yearly && {
                label: translate('Yearly cost'),
                value: defaultCurrency(estimate.infosystem_yearly.current),
                footer: translate('Recurring charges over a year'),
              },
            ].filter(Boolean)}
          />
        )}
      </CardContent>
    </Card>
  );
};

/** The scenario so far: its size, what it moves, and the way on. */
export const ScenarioBar: FC<{
  changes: number;
  difference: string | number;
  /** The estimate's resources, which tell what is billed by usage. */
  resources: EstimateResource[];
  concealed: boolean;
  isRecalculating: boolean;
  onReview(): void;
  onClear(): void;
}> = ({
  changes,
  difference,
  resources,
  concealed,
  isRecalculating,
  onReview,
  onClear,
}) => (
  <div
    className="sticky bottom-0 z-10 -mx-1 px-1 pb-4 pt-2 bg-page"
    data-testid="scenario-bar"
  >
    <Card>
      <CardContent className="flex flex-wrap items-center gap-3">
        <ListChecksIcon weight="bold" className="text-tertiary" aria-hidden />
        <span className="font-semibold" data-testid="scenario-summary">
          {translate('Scenario: {changes}', {
            changes: formatChangeCount(changes),
          })}
          {!concealed && (
            <>
              {' · '}
              <ScenarioEffect difference={difference} resources={resources} />
            </>
          )}
        </span>
        <Recalculating active={isRecalculating} />
        <div className="ms-auto flex gap-2">
          <BaseButton
            size="sm"
            variant="tertiary"
            label={translate('Clear')}
            iconNode={<ArrowCounterClockwiseIcon weight="bold" />}
            onClick={onClear}
            disabled={!changes}
            disabledReason={translate('The scenario is empty.')}
          />
          <BaseButton
            size="sm"
            variant="primary"
            label={translate('Review')}
            onClick={onReview}
            disabled={!changes}
            disabledReason={translate(
              'Add a suggestion or plan a change first.',
            )}
          />
        </div>
      </CardContent>
    </Card>
  </div>
);

const SuggestionList: FC<{
  suggestions: Suggestion[];
  concealed: boolean;
}> = ({ suggestions, concealed }) => {
  const { isApplied, toggleSuggestion } = useScenario();
  if (!suggestions.length) {
    return (
      <EmptyState
        title={translate('Nothing to suggest')}
        message={translate(
          'Every component has the resources it expects, no cheaper plan prices the same components, and no price change is scheduled. You can still plan a change of your own.',
        )}
      />
    );
  }
  return (
    <div className="flex flex-col gap-3" data-testid="suggestions">
      {suggestions.map((suggestion) => (
        <SuggestionCard
          key={suggestion.key}
          suggestion={suggestion}
          applied={isApplied(suggestion.key)}
          onToggle={(on) => toggleSuggestion(suggestion, on)}
          concealed={concealed}
        />
      ))}
    </div>
  );
};

export const SuggestionsView: FC<{ infosystem: Infosystem }> = ({
  infosystem,
}) => {
  const router = useRouter();
  const plan = useScenario();
  const result = useScenarioEstimate(
    infosystem.uuid,
    plan.scenario,
    plan.month,
    infosystem.project,
  );
  const suggestions = useSuggestions(infosystem.uuid, plan.month);
  const { estimate } = result;
  if (result.isLoading) return <LoadingSpinner />;
  if (!estimate) {
    if (result.refusal) return <CostsRefused reason={result.refusal} />;
    return <LoadingErred loadData={result.refetch} />;
  }
  const concealed = isPriceConcealed();
  const changes = countChanges(plan.scenario, estimate.resources);
  const difference = estimate.infosystem_monthly
    ? estimate.infosystem_monthly.difference
    : sumOf(estimate).difference;
  const goWizard = (step?: string) =>
    router.stateService.go('infosystem.plan-new', {
      infosystem_uuid: infosystem.uuid,
      step,
    });
  const suggestionsRefusal = getEstimateRefusal(suggestions.error);
  return (
    <div className="flex flex-col gap-4">
      <CostHeader
        estimate={estimate}
        month={plan.month}
        concealed={concealed}
        onPlan={() => goWizard()}
      />
      <SharedComponents estimate={estimate} />
      {suggestions.isLoading ? (
        <LoadingSpinner />
      ) : suggestionsRefusal ? (
        <CostsRefused reason={suggestionsRefusal} />
      ) : suggestions.error ? (
        <LoadingErred loadData={suggestions.refetch} />
      ) : (
        <SuggestionList
          suggestions={suggestions.data || []}
          concealed={concealed}
        />
      )}
      <ScenarioBar
        changes={changes}
        difference={difference}
        resources={estimate.resources}
        concealed={concealed}
        isRecalculating={result.isRecalculating}
        onReview={() => goWizard('review')}
        onClear={plan.clear}
      />
    </div>
  );
};

export const PlanPage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  return infosystem ? <SuggestionsView infosystem={infosystem} /> : null;
};
