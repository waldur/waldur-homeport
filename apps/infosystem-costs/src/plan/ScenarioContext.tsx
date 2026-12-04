import {
  createContext,
  FC,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Suggestion } from 'waldur-js-client';

import {
  Addition,
  EMPTY_SCENARIO,
  getMonthOptions,
  ResourceEdit,
  Scenario,
} from './scenario';
import {
  GoalKey,
  isSuggestionApplied,
  withoutSuggestion,
  withSuggestion,
} from './suggestions';

/** What the user is planning for one infosystem, across its Plan pages. */
interface PlanState {
  scenario: Scenario;
  /** The first day of the month the changes take effect, YYYY-MM-DD. */
  month: string;
  goal?: GoalKey;
  /** The resources picked in the wizard, by UUID. */
  picked: string[];
}

interface ScenarioContextValue extends PlanState {
  months: string[];
  setMonth(month: string): void;
  setGoal(goal: GoalKey): void;
  setPicked(picked: string[]): void;
  setEdit(uuid: string, edit: ResourceEdit | undefined): void;
  setAdditions(update: (additions: Addition[]) => Addition[]): void;
  toggleSuggestion(suggestion: Suggestion, on: boolean): void;
  isApplied(key: string): boolean;
  clear(): void;
}

const ScenarioContext = createContext<ScenarioContextValue>(null);

export const getStorageKey = (infosystemUuid: string) =>
  `infosystem-plan-${infosystemUuid}`;

/** The saved plan, or nothing when storage is unavailable or the plan is
 * from a month that has passed. */
const load = (key: string, months: string[]): PlanState | undefined => {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return undefined;
    const saved = JSON.parse(raw) as PlanState;
    if (!saved?.scenario?.edits || !Array.isArray(saved.scenario.additions)) {
      return undefined;
    }
    return {
      scenario: saved.scenario,
      month: months.includes(saved.month) ? saved.month : months[0],
      goal: saved.goal,
      picked: Array.isArray(saved.picked) ? saved.picked : [],
    };
  } catch {
    return undefined;
  }
};

const save = (key: string, state: PlanState) => {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Private mode or a full quota: the plan lives as long as the page.
  }
};

/**
 * The scenario shared by the suggestions page and the wizard of one
 * infosystem, kept in the session so that a reload does not lose it.
 */
export const ScenarioProvider: FC<
  PropsWithChildren<{ infosystemUuid: string }>
> = ({ infosystemUuid, children }) => {
  const months = useMemo(() => getMonthOptions(), []);
  const key = getStorageKey(infosystemUuid);
  const [state, setState] = useState<PlanState>(
    () =>
      load(key, months) || {
        scenario: EMPTY_SCENARIO,
        month: months[0],
        picked: [],
      },
  );

  useEffect(() => save(key, state), [key, state]);

  const setScenario = useCallback(
    (update: (scenario: Scenario) => Scenario) =>
      setState((current) => ({
        ...current,
        scenario: update(current.scenario),
      })),
    [],
  );
  const setEdit = useCallback(
    (uuid: string, edit: ResourceEdit | undefined) =>
      setScenario((current) => {
        const edits = { ...current.edits };
        if (edit) edits[uuid] = edit;
        else delete edits[uuid];
        return { ...current, edits };
      }),
    [setScenario],
  );
  const setAdditions = useCallback(
    (update: (additions: Addition[]) => Addition[]) =>
      setScenario((current) => ({
        ...current,
        additions: update(current.additions),
      })),
    [setScenario],
  );
  const toggleSuggestion = useCallback(
    (suggestion: Suggestion, on: boolean) =>
      setScenario((current) =>
        on
          ? withSuggestion(current, suggestion)
          : withoutSuggestion(current, suggestion.key),
      ),
    [setScenario],
  );
  const setMonth = useCallback(
    (month: string) => setState((current) => ({ ...current, month })),
    [],
  );
  const setGoal = useCallback(
    (goal: GoalKey) => setState((current) => ({ ...current, goal })),
    [],
  );
  const setPicked = useCallback(
    (picked: string[]) => setState((current) => ({ ...current, picked })),
    [],
  );
  const clear = useCallback(
    () =>
      setState((current) => ({
        ...current,
        scenario: EMPTY_SCENARIO,
        goal: undefined,
        picked: [],
      })),
    [],
  );

  const value = useMemo<ScenarioContextValue>(
    () => ({
      ...state,
      months,
      setMonth,
      setGoal,
      setPicked,
      setEdit,
      setAdditions,
      toggleSuggestion,
      isApplied: (suggestionKey: string) =>
        isSuggestionApplied(state.scenario, suggestionKey),
      clear,
    }),
    [
      state,
      months,
      setMonth,
      setGoal,
      setPicked,
      setEdit,
      setAdditions,
      toggleSuggestion,
      clear,
    ],
  );

  return (
    <ScenarioContext.Provider value={value}>
      {children}
    </ScenarioContext.Provider>
  );
};

export const useScenario = () => {
  const value = useContext(ScenarioContext);
  if (!value) {
    throw new Error('useScenario must be used inside a ScenarioProvider.');
  }
  return value;
};
