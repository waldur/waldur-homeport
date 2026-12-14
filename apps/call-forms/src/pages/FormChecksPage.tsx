import { ArrowRightIcon, CheckCircleIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { WorkflowCheckSeverity } from 'waldur-js-client';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import { AppLink, NoResult } from 'waldur-ui';

import {
  CallStep,
  EditableCall,
  FormFinding,
  useCallSteps,
  useFormChecks,
} from '../queries';
import { formHref, stepFormHref } from '../router';

const GROUPS: Array<{ severity: WorkflowCheckSeverity; title: () => string }> =
  [
    // No form finding stops the call; an error is listed all the same.
    { severity: 'error', title: () => translate('Errors') },
    { severity: 'warning', title: () => translate('Warnings') },
    { severity: 'info', title: () => translate('Notes') },
  ];

/**
 * Where "Show" opens a finding: its question, or its form, on the application
 * form's page or on that of the step the finding names, else of the first step
 * that uses the form.
 */
const findingHref = (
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

const FindingRow = ({
  finding,
  href,
}: {
  finding: FormFinding;
  href?: string;
}) => (
  <li
    className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-secondary bg-primary px-4 py-3"
    data-code={finding.code}
  >
    <div className="min-w-0 flex-1">
      <p className="font-semibold text-primary">{finding.title}</p>
      <p className="text-sm text-secondary">{finding.message}</p>
    </div>
    {href && (
      <AppLink
        to={href}
        className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand"
        // Every row has a Show link: screen readers hear which one.
        aria-label={translate('Show {name}', {
          // A question with no text is named by its form.
          name: finding.question || finding.form,
        })}
      >
        {translate('Show')}
        <ArrowRightIcon weight="bold" aria-hidden="true" />
      </AppLink>
    )}
  </li>
);

const NoFindings = () => (
  <NoResult
    icon={<CheckCircleIcon weight="bold" size={24} />}
    title={translate('No mistakes found in the forms')}
    message={translate(
      'The checks read the application form and the step forms this call owns. Forms other calls use too are left to staff.',
    )}
    noAction
  />
);

/** What the workflow check found in the call's forms, warnings first. */
export const FormChecksPage = ({ call }: { call: EditableCall }) => {
  const checks = useFormChecks(call.uuid);
  const steps = useCallSteps(call.uuid);
  return (
    <Page>
      <PageHeader
        title={translate('Form checks')}
        description={translate(
          'Mistakes in the forms of {call} that only show once people fill them in. None of them stops the call from being activated.',
          { call: call.name },
        )}
      />
      <QueryState
        query={checks}
        errorTitle={translate('Could not check the forms')}
        isEmpty={!checks.data?.length}
        empty={<NoFindings />}
      >
        {() => (
          <div className="flex flex-col gap-6">
            {GROUPS.map(({ severity, title }) => {
              const findings = checks.data.filter(
                (finding) => finding.severity === severity,
              );
              return findings.length ? (
                <section key={severity} aria-label={title()}>
                  <h2 className="mb-2 text-sm font-semibold text-secondary">
                    {translate('{group} ({count})', {
                      group: title(),
                      count: findings.length,
                    })}
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {findings.map((finding, index) => (
                      <FindingRow
                        key={`${finding.code}-${finding.question_uuid ?? finding.form}-${index}`}
                        finding={finding}
                        href={findingHref(call, steps.data, finding)}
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
