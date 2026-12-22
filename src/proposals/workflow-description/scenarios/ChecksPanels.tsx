import { PlayIcon } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { FC, useCallback, useEffect, useMemo, useRef } from 'react';
import { WorkflowDescription } from 'waldur-js-client';

import { AlertItem, BaseButton } from 'waldur-ui';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useNotify } from '@/store/notify';

import { PanelHeaderControls } from '../PanelHeaderControls';
import { OpenStep } from '../RoleMatrix';

import { lastRunError } from './CallScenariosSubtitle';
import { ScenariosTable } from './CheckResults';
import { coverageText, scenarioRows } from './checks';
import {
  callScenariosFinished,
  useCallScenarios,
  useRunCallScenarios,
} from './queries';

const useStepNames = (description?: WorkflowDescription) =>
  useMemo(
    () =>
      new Map((description?.steps ?? []).map((step) => [step.key, step.name])),
    [description],
  );

/** Calls ``onFinished`` once a run asked for has finished. */
const useRunFinished = (running: boolean, onFinished: () => void) => {
  const wasRunning = useRef(running);
  useEffect(() => {
    if (wasRunning.current && !running) {
      onFinished();
    }
    wasRunning.current = running;
  }, [running, onFinished]);
};

/**
 * A template's saved scenarios: each by name, what it is about and, expanded,
 * what it checks. Definitions only: they run on each call created from the
 * template, from the call's Validation page.
 */
export const TemplateScenariosPanel: FC<{
  scenarios: Array<Record<string, any>>;
  description?: WorkflowDescription;
}> = ({ scenarios, description }) => {
  const names = useStepNames(description);
  const rows = useMemo(() => scenarioRows(scenarios, undefined), [scenarios]);
  if (!rows.length) {
    return (
      <p className="text-quaternary mb-0" data-testid="template-scenarios">
        {translate('The template carries no saved scenarios.')}
      </p>
    );
  }
  return (
    <div data-testid="template-scenarios">
      <p className="text-quaternary">
        {translate(
          "These scenarios run on each call created from this template, from the call's Validation page.",
        )}
      </p>
      <ScenariosTable
        name="template-scenarios"
        rows={rows}
        loaded={scenarios}
        names={names}
        withResults={false}
      />
    </div>
  );
};

const NoTemplate = () => (
  <p className="text-quaternary mb-0">
    {translate(
      'This call was not created from a template, so it has no saved scenarios to check.',
    )}
  </p>
);

/**
 * The scenarios of the template the call was created from, with how they
 * went when last run on the call; those who configure the call run them.
 */
export const CallScenariosPanel: FC<{
  callUuid: string;
  description: WorkflowDescription;
  canRun: boolean;
  onOpenStep?: OpenStep;
}> = ({ callUuid, description, canRun, onOpenStep }) => {
  const names = useStepNames(description);
  const { data, isLoading, isError, dataUpdatedAt } =
    useCallScenarios(callUuid);
  const run = useRunCallScenarios(callUuid);
  const { showErrorResponse } = useNotify();
  const running = data?.status === 'running';
  const client = useQueryClient();
  const onFinished = useCallback(
    () => callScenariosFinished(client, callUuid),
    [client, callUuid],
  );
  useRunFinished(running, onFinished);
  const rows = useMemo(
    () => scenarioRows(data?.scenarios, data?.results),
    [data?.scenarios, data?.results],
  );
  if (isLoading) return <LoadingSpinner />;
  if (isError || !data) {
    return (
      <p className="text-danger mb-0">
        {translate('The scenarios could not be loaded.')}
      </p>
    );
  }
  if (!data.template) return <NoTemplate />;
  if (!data.scenarios.length) {
    return (
      <p className="text-quaternary mb-0">
        {translate('The template carries no saved scenarios.')}
      </p>
    );
  }
  const gaps = coverageText(data.coverage, names);
  return (
    <div data-testid="call-scenarios">
      {canRun && (
        <PanelHeaderControls>
          <BaseButton
            variant="secondary"
            size="lg"
            label={running ? translate('Running…') : translate('Run scenarios')}
            iconNode={<PlayIcon weight="bold" />}
            pending={run.isPending || running}
            disabled={running}
            disabledReason={translate('The scenarios are running.')}
            onClick={() =>
              run.mutate(undefined, {
                onError: (error) =>
                  showErrorResponse(
                    error,
                    translate('The scenarios did not run.'),
                  ),
              })
            }
          />
        </PanelHeaderControls>
      )}
      {lastRunError(data) && (
        <AlertItem
          variant="error"
          title={translate('The last run kept no results')}
          body={data.error}
          data-testid="call-scenarios-error"
        />
      )}
      {gaps.length > 0 && (
        <AlertItem
          variant="warning"
          title={translate('Not every path is covered')}
          body={gaps.join(' ')}
          data-testid="scenario-coverage"
        />
      )}
      <ScenariosTable
        name={`call-scenarios-${callUuid}`}
        rows={rows}
        loaded={dataUpdatedAt}
        names={names}
        withResults
        onOpenStep={onOpenStep}
      />
    </div>
  );
};
