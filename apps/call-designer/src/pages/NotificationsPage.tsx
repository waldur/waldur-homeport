import { useCallback, useMemo, useRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  CallWorkflowStepNotificationRule,
  WorkflowCheckFinding,
  WorkflowDescriptionStep,
} from 'waldur-js-client';
import { Page, PageHeader, QueryState, SectionCard } from 'waldur-layout';
import {
  findingTarget,
  MailTarget,
  notificationMatrixRows,
  NotificationRulesTable,
  phaseHint,
  phaseTitle,
  RECIPIENTS,
  summaryText,
} from 'waldur-proposals';
import {
  AlertItem,
  AppLink,
  buttonVariants,
  SegmentedControl,
  Tabs,
  TabsList,
  TabsTrigger,
} from 'waldur-ui';

import { OtherMail } from '../components/OtherMail';
import { SharedWording } from '../components/SharedWording';
import { useOpenStepMail } from '../components/StepMailDialog';
import { StepMailTable } from '../components/StepMailTable';
import {
  EditableCall,
  isArchived,
  useNotificationRules,
  useWorkflowCheck,
  useWorkflowDescription,
} from '../queries';
import { checksHref, useUrlTab } from '../router';

type View = 'steps' | 'matrix';

const TABS = [{ key: 'steps' }, { key: 'other' }];

/** What the workflow check found in the rules, and the way to it. */
const FindingsSummary = ({
  callUuid,
  findings,
}: {
  callUuid: string;
  findings: WorkflowCheckFinding[];
}) => {
  if (!findings.length) {
    return null;
  }
  const count = (severity: WorkflowCheckFinding['severity']) =>
    findings.filter((finding) => finding.severity === severity).length;
  const errors = count('error');
  const warnings = count('warning');
  const notes = count('info');
  const summary = [
    summaryText({ error: errors, warning: warnings }),
    notes === 1
      ? translate('1 note')
      : notes
        ? translate('{count} notes', { count: notes })
        : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <AlertItem
      variant={errors ? 'error' : warnings ? 'warning' : 'info'}
      type="floating"
      className="bg-primary"
      title={translate('Notifications: {summary}.', { summary })}
      actions={
        <AppLink
          to={checksHref(callUuid)}
          className={buttonVariants({ variant: 'tertiary', size: 'sm' })}
        >
          {translate('Open checks')}
        </AppLink>
      }
    />
  );
};

/** The phase's rules by step and event, against those it mails. */
const Matrix = ({
  callUuid,
  steps,
  canEdit,
  exportSlot,
}: {
  callUuid: string;
  steps: WorkflowDescriptionStep[];
  canEdit: boolean;
  /** Where the table's Export goes. */
  exportSlot: HTMLElement | null;
}) => {
  const open = useOpenStepMail(callUuid, canEdit);
  const rows = useMemo(() => notificationMatrixRows({ steps }), [steps]);
  const recipients = useMemo(
    () =>
      RECIPIENTS.filter((recipient) =>
        rows.some((row) =>
          row.rules.some((rule) => rule.recipient === recipient),
        ),
      ),
    [rows],
  );
  const onOpen = useCallback(
    ({ step, stepName, ...mail }: MailTarget) =>
      open({ stepKey: step, stepName, mail }),
    [open],
  );
  return (
    <>
      <NotificationRulesTable
        rows={rows}
        recipients={recipients}
        namesStepOnce
        onOpen={onOpen}
        tableProps={{
          rows,
          hasPagination: false,
          enableExport: true,
          portal: { toolbar: exportSlot ?? undefined },
        }}
      />
      <p className="mt-2.5 mb-0 text-xs text-quaternary">
        {translate(
          'Only the audiences this phase mails have a column. Each entry opens its mail; one with a name is a rule for that evaluator role.',
        )}
      </p>
    </>
  );
};

const StepMail = ({
  call,
  steps,
  rules,
  findings,
  openStep,
}: {
  call: EditableCall;
  steps: WorkflowDescriptionStep[];
  rules: CallWorkflowStepNotificationRule[];
  findings: WorkflowCheckFinding[];
  openStep?: string;
}) => {
  const canEdit = !isArchived(call);
  const [view, setView] = useState<View>('steps');
  // Kept here: the open steps stay open while the matrix is looked at.
  const [toggled, setToggled] = useState<Record<string, boolean>>(
    openStep ? { [openStep]: true } : {},
  );
  const toggle = useCallback(
    (key: string) =>
      setToggled((current) => ({ ...current, [key]: !current[key] })),
    [],
  );
  const goingTo = useRef(openStep);
  const [exportSlot, setExportSlot] = useState<HTMLElement | null>(null);
  const phases = useMemo(
    () => [...new Set(steps.map((step) => step.phase))],
    [steps],
  );
  const [chosenPhase, setPhase] = useState(
    () => steps.find((step) => step.key === openStep)?.phase,
  );
  const phase = phases.includes(chosenPhase) ? chosenPhase : phases[0];
  const phaseSteps = useMemo(
    () => steps.filter((step) => step.phase === phase),
    [steps, phase],
  );
  const ruleCount = (key: typeof phase) =>
    steps
      .filter((step) => step.phase === key)
      .reduce((count, step) => count + step.notifications.length, 0);
  return (
    <SectionCard
      title={translate('Step mail')}
      description={
        canEdit
          ? translate(
              'Who is mailed on which event of each step. Open a mail to see it as it would be sent, change its rule or word it.',
            )
          : translate(
              'Who is mailed on which event of each step. Open a mail to see it as it would be sent.',
            )
      }
      actions={
        // Export comes and goes before the switch, which stays in place.
        <div className="flex flex-wrap items-center gap-3">
          <div ref={setExportSlot} className="flex empty:hidden" />
          <SegmentedControl<View>
            aria-label={translate('View')}
            size="lg"
            value={view}
            onValueChange={setView}
            options={[
              { value: 'steps', label: translate('By step') },
              { value: 'matrix', label: translate('Matrix') },
            ]}
          />
        </div>
      }
    >
      {phases.length > 1 && (
        <Tabs
          value={phase}
          onValueChange={(key) => setPhase(key as typeof phase)}
        >
          <TabsList aria-label={translate('Phase')}>
            {phases.map((key) => (
              <TabsTrigger
                key={key}
                value={key}
                hint={phaseHint(key)}
                count={ruleCount(key)}
              >
                {phaseTitle(key)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      <div>
        {view === 'steps' ? (
          <StepMailTable
            callUuid={call.uuid}
            steps={phaseSteps}
            rules={rules}
            findings={findings}
            canEdit={canEdit}
            toggled={toggled}
            toggle={toggle}
            goingTo={goingTo}
          />
        ) : (
          <Matrix
            callUuid={call.uuid}
            steps={phaseSteps}
            canEdit={canEdit}
            exportSlot={exportSlot}
          />
        )}
      </div>
    </SectionCard>
  );
};

/** Who the call mails, and when: the rules of its steps and the mail it sends
 * without one, each as it would be sent. */
export const NotificationsPage = ({
  call,
  stepKey,
}: {
  call: EditableCall;
  /** The step to open on, by its key. */
  stepKey?: string;
}) => {
  const { activeKey, handleSelect } = useUrlTab(TABS);
  const description = useWorkflowDescription(call.uuid);
  const rules = useNotificationRules(call.uuid);
  const check = useWorkflowCheck(call.uuid);
  const findings = useMemo(
    () =>
      (check.data?.findings ?? []).filter(
        (finding) => findingTarget(finding)?.kind === 'notifications',
      ),
    [check.data],
  );
  return (
    <Page>
      <PageHeader
        title={translate('Notifications')}
        description={translate(
          'Who {call} mails, and when. Previews use an example proposal; nobody but you is mailed from this page.',
          { call: call.name },
        )}
      />
      <QueryState
        query={{
          // The check only adds to the page, so its failure is not the page's;
          // coming in late it would push the rows down.
          isLoading:
            description.isLoading || rules.isLoading || check.isLoading,
          isError: description.isError || rules.isError,
          refetch: () => Promise.all([description.refetch(), rules.refetch()]),
        }}
        errorTitle={translate('Could not load the notifications')}
      >
        {() => (
          <Tabs
            // What is open on a tab stays open while the other is looked at.
            mount="visited"
            value={activeKey}
            onValueChange={handleSelect}
            listProps={{ className: 'mb-5' }}
            items={[
              {
                value: 'steps',
                title: translate('Step mail'),
                content: (
                  <div className="flex flex-col gap-4">
                    <FindingsSummary callUuid={call.uuid} findings={findings} />
                    <StepMail
                      call={call}
                      steps={description.data.steps}
                      rules={rules.data}
                      findings={findings}
                      openStep={stepKey}
                    />
                    <SharedWording call={call} steps={description.data.steps} />
                  </div>
                ),
              },
              {
                value: 'other',
                title: translate('Other mail'),
                content: (
                  <OtherMail
                    call={call}
                    mails={description.data.notifications.always_sent}
                  />
                ),
              },
            ]}
          />
        )}
      </QueryState>
    </Page>
  );
};
