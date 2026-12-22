import {
  ArrowRightIcon,
  ArrowSquareOutIcon,
  CheckCircleIcon,
} from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { WorkflowCheckFinding, WorkflowCheckSeverity } from 'waldur-js-client';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import { findingTarget, findingWhere } from 'waldur-proposals';
import { AppLink, NoResult } from 'waldur-ui';

import { callManageTabUrl, callSettingsUrl, callValidationUrl } from '../links';
import {
  CallStep,
  EditableCall,
  FormFinding,
  isFormFinding,
  useCallSteps,
  useWorkflowCheck,
} from '../queries';
import { formHref, stepFormHref, workflowStepsHref } from '../router';
import { useConfigureStep } from '../stepConfig';

const GROUPS: Array<{ severity: WorkflowCheckSeverity; title: () => string }> =
  [
    { severity: 'error', title: () => translate('Errors') },
    { severity: 'warning', title: () => translate('Warnings') },
    { severity: 'info', title: () => translate('Notes') },
  ];

const LINK_CLASSES =
  'inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand';

/**
 * Where a form finding is fixed: its question, or its form, on the
 * application form's page or on that of the step the finding names, else of
 * the first step that uses the form.
 */
const formFindingHref = (
  call: EditableCall,
  steps: CallStep[] | undefined,
  finding: FormFinding,
) => {
  if (!finding.form_uuid) {
    return undefined;
  }
  const question = finding.question_uuid ?? undefined;
  if (finding.form_uuid === call.compliance_checklist) {
    return formHref(call.uuid, question);
  }
  const using = steps?.filter((item) => item.checklist === finding.form_uuid);
  const step = using?.find((item) => item.key === finding.step) ?? using?.[0];
  return step ? stepFormHref(call.uuid, step.uuid, question) : undefined;
};

type FindingAction =
  { href: string; external?: boolean } | { onClick(): void } | undefined;

/**
 * Where a finding is fixed: a form's question, a step's settings opened on
 * this page, or, for what the app does not set yet, the call in the portal.
 */
const useFindingAction = (call: EditableCall) => {
  const steps = useCallSteps(call.uuid);
  const configure = useConfigureStep(call);
  return (finding: WorkflowCheckFinding): FindingAction => {
    if (isFormFinding(finding)) {
      const href = formFindingHref(call, steps.data, finding);
      return href ? { href } : undefined;
    }
    const target = findingTarget(finding);
    switch (target?.kind) {
      case 'step':
        return configure
          ? {
              onClick: () =>
                void configure({ key: target.step }, target.page, target.field),
            }
          : { href: workflowStepsHref(call.uuid) };
      case 'notifications':
        return {
          href: callValidationUrl(call.uuid, 'notifications'),
          external: true,
        };
      case 'call':
        if (target.tab === 'steps-settings') {
          return { href: workflowStepsHref(call.uuid) };
        }
        return {
          href:
            target.page === 'manage'
              ? callManageTabUrl(call.uuid, target.tab)
              : callSettingsUrl(call.uuid, target.tab),
          external: true,
        };
      default:
        return undefined;
    }
  };
};

const ShowFinding = ({
  action,
  name,
}: {
  action: FindingAction;
  name: string;
}) => {
  if (!action) {
    return null;
  }
  // Every row has a Show link: screen readers hear which one.
  const label = translate('Show {name}', { name });
  if ('onClick' in action) {
    return (
      <button
        type="button"
        className={LINK_CLASSES}
        aria-label={label}
        onClick={action.onClick}
      >
        {translate('Show')}
        <ArrowRightIcon weight="bold" aria-hidden="true" />
      </button>
    );
  }
  return (
    <AppLink to={action.href} className={LINK_CLASSES} aria-label={label}>
      {translate('Show')}
      {action.external ? (
        <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
      ) : (
        <ArrowRightIcon weight="bold" aria-hidden="true" />
      )}
    </AppLink>
  );
};

const FindingRow = ({
  finding,
  action,
}: {
  finding: WorkflowCheckFinding;
  action: FindingAction;
}) => {
  const where = findingWhere(finding);
  return (
    <li
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-secondary bg-primary px-4 py-3"
      data-code={finding.code}
    >
      <div className="min-w-0 flex-1">
        <p className="text-xs text-tertiary">
          {where.setting ? `${where.scope} · ${where.setting}` : where.scope}
        </p>
        <p className="font-semibold text-primary">{finding.title}</p>
        <p className="text-sm text-secondary">{finding.message}</p>
      </div>
      <ShowFinding
        action={action}
        // A question with no text is named by its form.
        name={
          finding.question ||
          finding.form ||
          (where.setting ? `${where.scope}, ${where.setting}` : where.scope)
        }
      />
    </li>
  );
};

const NoFindings = () => (
  <NoResult
    icon={<CheckCircleIcon weight="bold" size={24} />}
    title={translate('No mistakes found')}
    message={translate(
      'The checks read the call’s workflow steps, its settings, and the application form and step forms it owns. Forms other calls use too are left to staff.',
    )}
    noAction
  />
);

/**
 * What the workflow check found in the call's forms, steps and settings,
 * errors first, each with a way to where it is fixed.
 */
export const ChecksPage = ({ call }: { call: EditableCall }) => {
  const check = useWorkflowCheck(call.uuid);
  const actionOf = useFindingAction(call);
  const findings = check.data?.findings ?? [];
  return (
    <Page>
      <PageHeader
        title={translate('Checks')}
        description={translate(
          'Mistakes in the workflow and the forms of {call}. Errors stop the call from being activated; warnings and notes show what may go wrong once people use it.',
          { call: call.name },
        )}
      />
      <QueryState
        query={check}
        errorTitle={translate('Could not check the call')}
        isEmpty={!findings.length}
        empty={<NoFindings />}
      >
        {() => (
          <div className="flex flex-col gap-6">
            {GROUPS.map(({ severity, title }) => {
              const group = findings.filter(
                (finding) => finding.severity === severity,
              );
              return group.length ? (
                <section key={severity} aria-label={title()}>
                  <h2 className="mb-2 text-sm font-semibold text-secondary">
                    {translate('{group} ({count})', {
                      group: title(),
                      count: group.length,
                    })}
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {group.map((finding, index) => (
                      <FindingRow
                        key={`${finding.code}-${finding.step ?? ''}-${finding.question_uuid ?? finding.form ?? ''}-${index}`}
                        finding={finding}
                        action={actionOf(finding)}
                      />
                    ))}
                  </ul>
                </section>
              ) : null;
            })}
          </div>
        )}
      </QueryState>
    </Page>
  );
};
