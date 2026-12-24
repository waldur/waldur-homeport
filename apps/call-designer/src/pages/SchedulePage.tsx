import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import {
  callWorkflowDescriptionKey,
  useCallWorkflowDescription,
} from 'waldur-proposals';
import { Tabs } from 'waldur-ui';

import { DecisionAndDaysOffCard } from '../components/schedule/DecisionAndDaysOffCard';
import { RoundPlansCard } from '../components/schedule/RoundPlansCard';
import { StepDurationsCard } from '../components/schedule/StepDurationsCard';
import {
  callChanged,
  EditableCall,
  isArchived,
  useCall,
  useCallSteps,
  useManagingOrganisation,
  useOrganisationDaysOff,
} from '../queries';
import { durationStages, plannedDays } from '../schedule';
import { setUnsavedChanges } from '../unsavedChanges';

/** Every round's schedule, read by the portal's round pages too. */
const ROUND_SCHEDULE_KEY = 'RoundSchedule';

/** Keeps the page's unsaved durations, so leaving it asks first. The other
 * settings are saved from their own dialogs. */
const useUnsavedDurations = () => {
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    setUnsavedChanges(
      dirty,
      translate('The schedule has changes that are not saved.'),
    );
    if (!dirty) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => () => setUnsavedChanges(false), []);
  return setDirty;
};

/**
 * How long the call's evaluation takes. One tab holds what applies to every
 * round: each step's duration, the decision target and the days not
 * worked; the other shows what they make of each round's plan.
 */
export const SchedulePage = ({ call }: { call: EditableCall }) => {
  const queryClient = useQueryClient();
  const full = useCall(call.uuid);
  const description = useCallWorkflowDescription(call.uuid);
  const steps = useCallSteps(call.uuid);
  const organisation = useManagingOrganisation(call.manager_uuid);
  const daysOff = useOrganisationDaysOff(call.manager_uuid);
  const setDurationsDirty = useUnsavedDurations();

  // A duration or a day off moves every round's plan and what the workflow
  // check finds.
  const scheduleChanged = useCallback(async () => {
    await Promise.all([
      callChanged(queryClient),
      queryClient.invalidateQueries({
        queryKey: callWorkflowDescriptionKey(call.uuid),
      }),
      queryClient.invalidateQueries({
        queryKey: [ROUND_SCHEDULE_KEY, call.uuid],
      }),
    ]);
  }, [queryClient, call.uuid]);

  const countsWorkingDays = Boolean(
    organisation.data?.count_working_days ??
    description.data?.call.rounds.find((round) => round.schedule)?.schedule
      ?.calendar.count_working_days,
  );
  const planned = useMemo(
    () =>
      description.data
        ? plannedDays(durationStages(description.data, steps.data))
        : 0,
    [description.data, steps.data],
  );

  return (
    <Page>
      <PageHeader
        title={translate('Schedule')}
        description={translate(
          'How long each step takes, and when it is due in each round.',
        )}
      />
      <QueryState
        query={full}
        errorTitle={translate('Could not load the call')}
      >
        {() => (
          <QueryState
            query={description}
            errorTitle={translate("Could not load the call's workflow")}
          >
            {() => {
              const readOnly = isArchived(full.data);
              return (
                <Tabs
                  mount="all"
                  defaultValue="every-round"
                  listProps={{ className: 'mb-5' }}
                  items={[
                    {
                      value: 'every-round',
                      title: translate('For every round'),
                      content: (
                        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
                          <div>
                            <StepDurationsCard
                              call={full.data}
                              description={description.data}
                              steps={steps.data}
                              stepsFailed={steps.isError}
                              countsWorkingDays={countsWorkingDays}
                              readOnly={readOnly}
                              onSaved={scheduleChanged}
                              onDirtyChange={setDurationsDirty}
                            />
                          </div>
                          <div>
                            <DecisionAndDaysOffCard
                              call={full.data}
                              plannedDays={planned}
                              countsWorkingDays={countsWorkingDays}
                              organisation={organisation.data}
                              daysOff={daysOff.data}
                              readOnly={readOnly}
                              onSaved={scheduleChanged}
                            />
                          </div>
                        </div>
                      ),
                    },
                    {
                      value: 'rounds',
                      title: translate("Each round's plan"),
                      content: (
                        <RoundPlansCard
                          callUuid={call.uuid}
                          description={description.data}
                        />
                      ),
                    },
                  ]}
                />
              );
            }}
          </QueryState>
        )}
      </QueryState>
    </Page>
  );
};
