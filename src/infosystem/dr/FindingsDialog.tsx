import { ListChecksIcon, PencilSimpleIcon } from '@phosphor-icons/react';
import { FC, ReactNode } from 'react';
import { DrPolicy, InfosystemEnvironment } from 'waldur-js-client';

import { Badge, BaseButton } from 'waldur-ui';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';

import { GateDialog } from './gates';
import { PlanFindings } from './plan';
import { DrPlanFinding, DrPlanOperation, useDrPlan } from './queries';
import { ManifestErrors, TargetFitDetails, useTargetFit } from './targetFit';

const Section: FC<{
  title: string;
  count: number;
  testId: string;
  children: ReactNode;
}> = ({ title, count, testId, children }) => (
  <section className="flex flex-col gap-3" data-testid={testId}>
    <h3 className="mb-0 flex items-center gap-2 text-sm font-semibold text-primary">
      {title}
      <Badge variant="neutral" size="sm" data-testid={`${testId}-count`}>
        {count}
      </Badge>
    </h3>
    {children}
  </section>
);

/**
 * Every finding of an operation's plan, in sections: the plan's own, how
 * well the restore target fits, and the manifest's errors. A finding about
 * a gate opens the gate's dialog.
 */
export const FindingsDialog: FC<{
  resolve: {
    infosystem: InfosystemEnvironment;
    policy?: DrPolicy;
    operation: DrPlanOperation;
  };
}> = ({ resolve: { infosystem, policy, operation } }) => {
  const { openDialog, closeDialog } = useModal();
  const plan = useDrPlan(infosystem.uuid, operation);
  const fitted = operation !== 'failback';
  const fit = useTargetFit(infosystem.uuid, undefined, fitted);
  const findings = plan.data?.findings || [];
  const fitCount = fit.groups.length + (fit.unverified > 0 ? 1 : 0);

  const configureGate = (finding: DrPlanFinding) => {
    const row = (plan.data?.rows || []).find(
      (item) => item.type === 'gate' && item.gate.uuid === finding.gate,
    );
    if (!row || row.type !== 'gate') return null;
    return (
      <BaseButton
        variant="tertiary"
        size="sm"
        label={translate('Configure gate')}
        iconNode={<PencilSimpleIcon weight="bold" />}
        onClick={() => {
          closeDialog();
          openDialog(GateDialog, {
            resolve: { infosystem, policy, gate: row.gate, operation },
            size: 'lg',
          });
        }}
      />
    );
  };

  return (
    <ModalDialog
      title={translate('Plan findings')}
      iconNode={<ListChecksIcon weight="bold" />}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      {plan.isLoading ? (
        <LoadingSpinner />
      ) : (
        <div className="flex flex-col gap-6" data-testid="dr-findings-dialog">
          {findings.length > 0 && (
            <Section
              title={translate('Plan')}
              count={findings.length}
              testId="dr-findings-plan"
            >
              <PlanFindings findings={findings} renderActions={configureGate} />
            </Section>
          )}
          {fitted && fitCount > 0 && (
            <Section
              title={translate('Target fit')}
              count={fitCount}
              testId="dr-findings-fit"
            >
              <TargetFitDetails fit={fit} hideManifestErrors />
            </Section>
          )}
          {fitted && fit.manifestErrors.length > 0 && (
            <Section
              title={translate('Manifest errors')}
              count={fit.manifestErrors.length}
              testId="dr-findings-manifest"
            >
              <ManifestErrors errors={fit.manifestErrors} />
            </Section>
          )}
        </div>
      )}
    </ModalDialog>
  );
};
