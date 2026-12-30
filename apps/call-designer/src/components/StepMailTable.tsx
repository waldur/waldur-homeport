import { PlusCircleIcon } from '@phosphor-icons/react';
import {
  createContext,
  MutableRefObject,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  CallWorkflowStepNotificationRule,
  WorkflowCheckFinding,
  WorkflowDescriptionStep,
} from 'waldur-js-client';
import {
  CustomisedMark,
  recipientLabel,
  RECIPIENTS,
  severityVariant,
  sortFindings,
  StepRulesTable,
} from 'waldur-proposals';
import {
  ActionsDropdown,
  Column,
  ExpandableContainer,
  renderFieldOrDash,
  Table,
  useRowsTable,
} from 'waldur-table';
import {
  AlertItem,
  Badge,
  DISABLED_STEP_ROW_CLASS,
  DisabledStepBadge,
  MenuActionItem,
} from 'waldur-ui';

import { useOpenStepMail } from './StepMailDialog';

interface StepMailRow {
  key: string;
  step: WorkflowDescriptionStep;
  rules: CallWorkflowStepNotificationRule[];
  /** What the workflow check found in them. */
  findings: WorkflowCheckFinding[];
}

interface StepMailContextValue {
  callUuid: string;
  canEdit: boolean;
  open: ReturnType<typeof useOpenStepMail>;
  /** The step to bring into view, until it is. */
  goingTo: MutableRefObject<string | undefined>;
}

const StepMailContext = createContext<StepMailContextValue>(null);

/** Whom the step's enabled rules mail, in the matrix's order. */
const audiences = (rules: CallWorkflowStepNotificationRule[]) => {
  const mailed = rules.filter((rule) => rule.is_enabled !== false);
  return RECIPIENTS.filter((recipient) =>
    mailed.some((rule) => rule.recipient === recipient),
  )
    .map(recipientLabel)
    .join(', ');
};

const StepCell = ({ row: { step } }: { row: StepMailRow }) => {
  const { goingTo } = useContext(StepMailContext);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (goingTo.current === step.key) {
      goingTo.current = undefined;
      ref.current?.scrollIntoView?.({ block: 'center' });
    }
  }, [goingTo, step.key]);
  return (
    <div ref={ref} className="flex flex-wrap items-center gap-1.5">
      <span className="text-primary">{step.name}</span>
      {!step.enabled && <DisabledStepBadge />}
      {!step.applicant.visible && (
        <Badge variant="neutral" size="sm" shape="pill" tone="outline">
          {translate('Hidden from applicants')}
        </Badge>
      )}
      {step.notifications.some((rule) => rule.step_customised) && (
        <CustomisedMark forStep />
      )}
    </div>
  );
};

/** Each kind of finding once, as its worst, which comes first: the expanded
 * row explains every one. */
const FindingsCell = ({ row: { findings } }: { row: StepMailRow }) => {
  const kinds = findings.filter(
    (finding, index) =>
      findings.findIndex(({ title }) => title === finding.title) === index,
  );
  return kinds.length ? (
    <div className="flex flex-wrap gap-1.5">
      {kinds.map((finding) => (
        <Badge
          key={finding.title}
          variant={severityVariant(finding.severity)}
          size="sm"
          shape="pill"
          tone="outline"
        >
          {finding.title}
        </Badge>
      ))}
    </div>
  ) : (
    <>{renderFieldOrDash(null)}</>
  );
};

const StepRules = ({ row }: { row: StepMailRow }) => {
  const { callUuid, canEdit, open } = useContext(StepMailContext);
  const { step, rules, findings } = row;
  return (
    <ExpandableContainer className="flex flex-col gap-3">
      {findings.map((finding, index) => (
        <AlertItem
          key={index}
          type="floating"
          variant={finding.severity}
          title={finding.title}
          body={finding.message}
        />
      ))}
      {rules.length ? (
        <StepRulesTable
          table={`StepMail-${callUuid}-${step.key}`}
          callUuid={callUuid}
          stepKey={step.key}
          step={step}
          rules={rules}
          canEdit={canEdit}
          onOpen={(rule, page) =>
            open({
              stepKey: step.key,
              stepName: step.name,
              rule: rule.uuid,
              page,
            })
          }
        />
      ) : (
        <p className="mb-0 text-tertiary">
          {translate('No rules: nobody is mailed about this step.')}
        </p>
      )}
    </ExpandableContainer>
  );
};

interface StepMailTableProps {
  callUuid: string;
  steps: WorkflowDescriptionStep[];
  rules: CallWorkflowStepNotificationRule[];
  findings: WorkflowCheckFinding[];
  canEdit: boolean;
  /** The steps whose rules are shown, by key. */
  toggled: Record<string, boolean>;
  toggle(key: string): void;
  goingTo: StepMailContextValue['goingTo'];
}

/** The mail of each step: how many rules, whom they mail and, in the
 * expanded row, the rules themselves. */
export const StepMailTable = ({
  callUuid,
  steps,
  rules,
  findings,
  canEdit,
  toggled,
  toggle,
  goingTo,
}: StepMailTableProps) => {
  const open = useOpenStepMail(callUuid, canEdit);
  const rows = useMemo<StepMailRow[]>(
    () =>
      steps.map((step) => ({
        key: step.key,
        step,
        rules: rules.filter((rule) => rule.step === step.key),
        findings: sortFindings(
          findings.filter((finding) => finding.step === step.key),
        ),
      })),
    [steps, rules, findings],
  );
  const tableProps = useRowsTable(`CallStepMail-${callUuid}`, rows, rows);
  const columns = useMemo<Column<StepMailRow>[]>(
    () => [
      {
        title: translate('Step'),
        width: '40%',
        ellipsis: false,
        rowHeader: true,
        render: StepCell,
      },
      {
        title: translate('Rules'),
        width: '10%',
        render: ({ row }) => <>{row.rules.length}</>,
      },
      {
        title: translate('Audience'),
        width: '30%',
        ellipsis: false,
        // Wide enough that a narrow window does not wrap it word by word.
        render: ({ row }) => (
          <div className="min-w-55">
            {renderFieldOrDash(audiences(row.rules))}
          </div>
        ),
      },
      {
        title: translate('To look at'),
        width: '20%',
        ellipsis: false,
        render: FindingsCell,
      },
    ],
    [],
  );
  const context = useMemo<StepMailContextValue>(
    () => ({ callUuid, canEdit, open, goingTo }),
    [callUuid, canEdit, open, goingTo],
  );
  return (
    <StepMailContext.Provider value={context}>
      <Table<StepMailRow>
        {...tableProps}
        rows={rows}
        rowKey="key"
        toggled={toggled}
        toggleRow={toggle}
        columns={columns}
        verboseName={translate('Workflow steps')}
        rowClass={({ row }) =>
          row.step.enabled ? '' : DISABLED_STEP_ROW_CLASS
        }
        hideTitle
        hasActionBar={false}
        hasPagination={false}
        cardBordered={false}
        bodyClassName="p-0"
        minHeight="auto"
        expandableRow={StepRules}
        rowActions={
          canEdit
            ? ({ row }) => (
                <ActionsDropdown row={row}>
                  <MenuActionItem
                    label={translate('Add rule')}
                    action={() =>
                      open({
                        stepKey: row.key,
                        stepName: row.step.name,
                        adding: true,
                      })
                    }
                    iconNode={<PlusCircleIcon weight="bold" />}
                  />
                </ActionsDropdown>
              )
            : undefined
        }
      />
    </StepMailContext.Provider>
  );
};
