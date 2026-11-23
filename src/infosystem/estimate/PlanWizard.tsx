import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowsInIcon,
  CopyIcon,
  DownloadSimpleIcon,
  ListChecksIcon,
  PlusCircleIcon,
  TrendUpIcon,
} from '@phosphor-icons/react';
import { useCurrentStateAndParams, useRouter } from '@uirouter/react';
import { FC, ReactNode, useEffect, useState } from 'react';
import { Component, Estimate, Infosystem, Suggestion } from 'waldur-js-client';

import {
  AlertItem,
  BADGE_STYLES,
  BaseButton,
  Card,
  CardContent,
  Checkbox,
  cn,
  ProgressSteps,
  saveFile,
  StatCardGrid,
} from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import { formatChangeCount } from '../plural';
import { getDetailsHiddenLabel } from '../utils';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

import { BillOfMaterials } from './BillOfMaterials';
import {
  CostsRefused,
  getCostTiles,
  isPriceConcealed,
  MonthSelect,
  NotIncluded,
  SharedComponents,
  Recalculating,
  ScenarioEffect,
  sumOf,
  SummaryNotes,
  useAllComponents,
  useCustomerProjects,
} from './EstimateParts';
import { countChanges } from './scenario';
import { useScenario } from './ScenarioContext';
import { SuggestionCard } from './SuggestionCard';
import {
  filterSuggestionsByGoal,
  getGoal,
  getGoalLabels,
  GoalKey,
  GOALS,
  scenarioToCsv,
  scenarioToJson,
} from './suggestions';
import { useScenarioEstimate } from './useScenarioEstimate';
import { useSuggestions } from './useSuggestions';

export const STEP_KEYS = ['goal', 'resources', 'adjust', 'review'] as const;

const getStepLabels = () => [
  translate('Goal'),
  translate('Resources'),
  translate('Adjust'),
  translate('Review'),
];

const GOAL_ICONS: Record<GoalKey, ReactNode> = {
  grow: <TrendUpIcon weight="bold" />,
  redundancy: <CopyIcon weight="bold" />,
  reduce: <ArrowsInIcon weight="bold" />,
  component: <PlusCircleIcon weight="bold" />,
  suggestions: <ListChecksIcon weight="bold" />,
};

type ScenarioEstimate = ReturnType<typeof useScenarioEstimate>;

interface StepProps {
  infosystem: Infosystem;
  estimate: Estimate;
  result: ScenarioEstimate;
  components: Component[];
  suggestions: Suggestion[];
  concealed: boolean;
}

/** The monthly difference of the scenario so far, kept up to date. */
const MiniSummary: FC<{
  estimate: Estimate;
  changes: number;
  isRecalculating: boolean;
  concealed: boolean;
}> = ({ estimate, changes, isRecalculating, concealed }) => {
  const figures = estimate.infosystem_monthly || sumOf(estimate);
  return (
    <div
      className="flex flex-wrap items-center gap-3 text-sm"
      data-testid="mini-summary"
    >
      <span className="font-semibold">{formatChangeCount(changes)}</span>
      {!concealed && (
        <span>
          <ScenarioEffect
            difference={figures.difference}
            resources={estimate.resources}
          />
          <span className="text-tertiary">
            {' · '}
            {translate('{now} now, {after} after', {
              now: defaultCurrency(figures.current),
              after: defaultCurrency(figures.changed),
            })}
          </span>
        </span>
      )}
      <Recalculating active={isRecalculating} />
    </div>
  );
};

const GoalStep: FC = () => {
  const { goal, setGoal } = useScenario();
  const labels = getGoalLabels();
  return (
    <div
      className="grid gap-3 sm:grid-cols-2"
      role="group"
      aria-label={translate('Goal')}
    >
      {GOALS.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={goal === item.key}
          onClick={() => setGoal(item.key)}
          data-testid={`goal-${item.key}`}
          className={cn(
            'flex items-start gap-3 rounded-xl border p-4 text-left transition-colors',
            goal === item.key
              ? 'border-brand ring-2 ring-[var(--bg-brand-subtle)]'
              : 'border-secondary hover:bg-primary-hover',
          )}
        >
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-lg',
              BADGE_STYLES.primary.light,
            )}
          >
            {GOAL_ICONS[item.key]}
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="font-semibold text-primary">
              {labels[item.key].title}
            </span>
            <span className="text-sm text-quaternary">
              {labels[item.key].description}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
};

const PinnedSuggestions: FC<{
  suggestions: Suggestion[];
  concealed: boolean;
}> = ({ suggestions, concealed }) => {
  const { goal, isApplied, toggleSuggestion, picked, setPicked } =
    useScenario();
  const relevant = filterSuggestionsByGoal(suggestions, goal);
  if (!relevant.length) return null;
  return (
    <div className="flex flex-col gap-3" data-testid="pinned-suggestions">
      <h5 className="mb-0">{translate('Suggested for this goal')}</h5>
      {relevant.map((suggestion) => (
        <SuggestionCard
          key={suggestion.key}
          suggestion={suggestion}
          applied={isApplied(suggestion.key)}
          concealed={concealed}
          onToggle={(on) => {
            toggleSuggestion(suggestion, on);
            const uuid = suggestion.resource_uuid;
            if (on && uuid && !picked.includes(uuid)) {
              setPicked([...picked, uuid]);
            }
          }}
        />
      ))}
    </div>
  );
};

const ResourcesStep: FC<StepProps> = ({
  estimate,
  components,
  suggestions,
  concealed,
}) => {
  const { picked, setPicked } = useScenario();
  const bound = estimate.resources.filter((entry) => entry.uuid);
  const toggle = (uuid: string, on: boolean) =>
    setPicked(on ? [...picked, uuid] : picked.filter((item) => item !== uuid));
  const groups = components.filter((component) => component.kind === 'bound');
  const grouped = new Set(groups.map((component) => component.uuid));
  const ungrouped = bound.filter(
    (entry) => !entry.components.some((ref) => grouped.has(ref.uuid)),
  );
  const renderResource = (entry: Estimate['resources'][number]) => (
    <Checkbox
      key={entry.uuid}
      checked={picked.includes(entry.uuid)}
      onCheckedChange={(on) => toggle(entry.uuid, on)}
      label={entry.name}
      description={[
        entry.offering_name,
        entry.plan_name,
        concealed
          ? ''
          : translate('{amount} / month', {
              amount: defaultCurrency(entry.current),
            }),
      ]
        .filter(Boolean)
        .join(' · ')}
    />
  );
  return (
    <div className="flex flex-col gap-5">
      <PinnedSuggestions suggestions={suggestions} concealed={concealed} />
      <div className="flex flex-col gap-4" data-testid="resource-picker">
        <h5 className="mb-0">{translate('Resources to change')}</h5>
        {groups.map((component) => {
          const rows = bound.filter((entry) =>
            entry.components.some((ref) => ref.uuid === component.uuid),
          );
          return (
            <fieldset key={component.uuid} className="flex flex-col gap-2">
              <legend className="text-base font-semibold mb-1">
                {component.name}
              </legend>
              {component.details_hidden ? (
                <span className="text-sm text-tertiary">
                  {getDetailsHiddenLabel()}
                </span>
              ) : rows.length ? (
                rows.map(renderResource)
              ) : (
                <span className="text-sm text-tertiary">
                  {translate('No resource is bound to this component.')}
                </span>
              )}
            </fieldset>
          );
        })}
        {ungrouped.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-base font-semibold mb-1">
              {translate('Other resources')}
            </legend>
            {ungrouped.map(renderResource)}
          </fieldset>
        )}
      </div>
    </div>
  );
};

const AdjustStep: FC<StepProps> = ({
  infosystem,
  estimate,
  result,
  components,
  concealed,
}) => {
  const plan = useScenario();
  const goal = getGoal(plan.goal);
  const { data: projects } = useCustomerProjects(
    infosystem.customer,
    !infosystem.project,
  );
  return (
    <div className="flex flex-col gap-4">
      <MiniSummary
        estimate={estimate}
        changes={countChanges(plan.scenario, estimate.resources)}
        isRecalculating={result.isRecalculating}
        concealed={concealed}
      />
      {result.error && !result.error.owner && (
        <AlertItem
          variant="error"
          type="floating"
          title={translate('Unable to price this scenario.')}
          body={result.error.messages.join(' ') || undefined}
        />
      )}
      <BillOfMaterials
        components={components}
        resources={estimate.resources}
        additionEntries={result.additionEntries}
        scenario={plan.scenario}
        error={result.error}
        concealed={concealed}
        projects={infosystem.project ? undefined : projects}
        defaultProject={result.defaultProject}
        setEdit={plan.setEdit}
        setAdditions={plan.setAdditions}
        infosystemUuid={infosystem.uuid}
        picked={plan.picked}
        actions={goal.actions}
        showPlanned={goal.planned}
      />
    </div>
  );
};

const ReviewStep: FC<StepProps> = ({
  infosystem,
  estimate,
  result,
  components,
  concealed,
}) => {
  const plan = useScenario();
  const changes = countChanges(plan.scenario, estimate.resources);
  return (
    <div className="flex flex-col gap-4" data-testid="review-step">
      {!concealed && (
        <StatCardGrid
          stats={getCostTiles(estimate, plan.month)}
          size="sm"
          spaceless
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <MonthSelect
          months={plan.months}
          month={plan.month}
          setMonth={plan.setMonth}
        />
        <Recalculating active={result.isRecalculating} />
      </div>
      <SummaryNotes estimate={estimate} concealed={concealed} />
      {result.error && (
        <AlertItem
          variant="error"
          type="floating"
          title={translate('Unable to price this scenario.')}
          body={result.error.messages.join(' ') || undefined}
        />
      )}
      {changes ? (
        <BillOfMaterials
          components={components}
          resources={estimate.resources}
          additionEntries={result.additionEntries}
          scenario={plan.scenario}
          error={result.error}
          concealed={concealed}
          setEdit={plan.setEdit}
          setAdditions={plan.setAdditions}
          infosystemUuid={infosystem.uuid}
          readOnly
          changedOnly
        />
      ) : (
        <AlertItem
          variant="info"
          type="floating"
          title={translate('The scenario has no changes yet.')}
        />
      )}
      <NotIncluded estimate={estimate} concealed={concealed} />
      <SharedComponents estimate={estimate} />
      <AlertItem
        variant="info"
        type="floating"
        title={translate(
          'Nothing is ordered. The scenario shows what the changes would cost; order them in the marketplace when you are ready.',
        )}
      />
    </div>
  );
};

const STEPS: FC<StepProps>[] = [
  GoalStep,
  ResourcesStep,
  AdjustStep,
  ReviewStep,
];

const initialStep = (step: string | undefined) => {
  const index = STEP_KEYS.indexOf(step as (typeof STEP_KEYS)[number]);
  return index < 0 ? 0 : index;
};

export const PlanWizardView: FC<{ infosystem: Infosystem }> = ({
  infosystem,
}) => {
  const router = useRouter();
  const { params } = useCurrentStateAndParams();
  const plan = useScenario();
  const [step, setStep] = useState(() => initialStep(params.step));
  const [reached, setReached] = useState(step);
  const result = useScenarioEstimate(
    infosystem.uuid,
    plan.scenario,
    plan.month,
    infosystem.project,
  );
  const suggestions = useSuggestions(infosystem.uuid, plan.month);
  const { data: components = [] } = useAllComponents(infosystem.uuid);
  const { estimate } = result;
  // Coming with a scenario already started, the suggestions are the goal.
  const changes = estimate
    ? countChanges(plan.scenario, estimate.resources)
    : 0;
  const goal = plan.goal || (changes ? 'suggestions' : undefined);
  const { setGoal } = plan;
  useEffect(() => {
    if (goal && goal !== plan.goal) setGoal(goal);
  }, [goal, plan.goal, setGoal]);

  if (result.isLoading) return <LoadingSpinner />;
  if (!estimate) {
    if (result.refusal) return <CostsRefused reason={result.refusal} />;
    return <LoadingErred loadData={result.refetch} />;
  }
  const concealed = isPriceConcealed();
  const labels = getStepLabels();
  const go = (index: number) => {
    setStep(index);
    setReached((current) => Math.max(current, index));
  };
  const backToSuggestions = () =>
    router.stateService.go('infosystem.plan', {
      infosystem_uuid: infosystem.uuid,
    });
  const blocked =
    step === 0 && !goal
      ? translate('Choose a goal first.')
      : step === 1 && !plan.picked.length && !changes
        ? translate('Pick a resource or add a suggestion first.')
        : '';
  const name = infosystem.name.replace(/[^\w-]+/g, '-').toLowerCase();
  const totals = estimate.infosystem_monthly
    ? {
        monthly: estimate.infosystem_monthly,
        yearly: estimate.infosystem_yearly,
        one_off: estimate.one_off,
      }
    : { monthly: sumOf(estimate), one_off: estimate.one_off };
  const exportJson = () =>
    saveFile(
      new Blob(
        [
          scenarioToJson(
            plan.scenario,
            estimate.resources,
            plan.month,
            result.defaultProject,
            concealed ? null : totals,
          ),
        ],
        { type: 'application/json' },
      ),
      `${name}-scenario.json`,
    );
  const exportCsv = () =>
    saveFile(
      new Blob([scenarioToCsv(estimate.resources)], { type: 'text/csv' }),
      `${name}-scenario.csv`,
    );
  const Step = STEPS[step];
  return (
    <div className="flex flex-col gap-4" data-testid="plan-wizard">
      <Card>
        <ProgressSteps
          className="rounded-t-xl pt-5"
          bgClass="bg-secondary"
          activeIndex={step}
          steps={labels.map((label, index) => ({
            key: STEP_KEYS[index],
            label,
            completed: index < step,
            disabled: index > reached,
          }))}
          onClick={(_, index) => index <= reached && go(index)}
        />
        <CardContent className="flex flex-col gap-4">
          <h4 className="mb-0">
            {step === 0
              ? translate('What do you want to achieve?')
              : getGoalLabels()[goal || 'suggestions'].title}
          </h4>
          <Step
            infosystem={infosystem}
            estimate={estimate}
            result={result}
            components={components}
            suggestions={suggestions.data || []}
            concealed={concealed}
          />
        </CardContent>
      </Card>
      <div
        className="sticky bottom-0 z-10 pb-4 pt-2 bg-page"
        data-testid="wizard-footer"
      >
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <BaseButton
              variant="tertiary"
              label={
                step === 0
                  ? translate('Back to suggestions')
                  : translate('Back')
              }
              iconNode={<ArrowLeftIcon weight="bold" />}
              onClick={() => (step === 0 ? backToSuggestions() : go(step - 1))}
            />
            <span className="grow text-center text-sm text-secondary">
              {translate('Step {number} of {count} — {label}', {
                number: step + 1,
                count: STEP_KEYS.length,
                label: labels[step],
              })}
            </span>
            {step < STEP_KEYS.length - 1 ? (
              <BaseButton
                variant="primary"
                label={translate('Continue')}
                iconNode={<ArrowRightIcon weight="bold" />}
                iconRight
                onClick={() => go(step + 1)}
                disabled={Boolean(blocked)}
                disabledReason={blocked}
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                <BaseButton
                  variant="tertiary"
                  label={translate('Back to suggestions')}
                  onClick={backToSuggestions}
                />
                <BaseButton
                  variant="tertiary"
                  label={translate('Export JSON')}
                  iconNode={<DownloadSimpleIcon weight="bold" />}
                  onClick={exportJson}
                />
                <BaseButton
                  variant="tertiary"
                  label={translate('Export CSV')}
                  iconNode={<DownloadSimpleIcon weight="bold" />}
                  onClick={exportCsv}
                  disabled={concealed}
                  disabledReason={translate(
                    'Prices are hidden on this portal.',
                  )}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export const PlanWizardPage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  return infosystem ? <PlanWizardView infosystem={infosystem} /> : null;
};
