import { useQuery } from '@tanstack/react-query';
import { FC, ReactNode, useMemo } from 'react';
import {
  LimitTypeEnum,
  marketplaceSlurmPeriodicUsagePoliciesPreviewImpact,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  Card,
  Code,
  DialogSection,
  PreBlock,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { FAST_STALE_TIME } from '@/core/constants';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { MermaidChart } from '@/core/MermaidChart';
import { policyPeriodOptions } from '@/customer/cost-policies/utils';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { propVal } from '@/property/propertyFields';
import { SimpleTable } from '@/table/SimpleTable';

const ENABLED_BADGE = { wording: 'enabled', display: 'badge' } as const;

/** A table sharing the dialog with other sections: one border. */
const TableBlock: FC<{ children: ReactNode }> = ({ children }) => (
  <Card variant="table" bordered>
    {children}
  </Card>
);

interface SlurmPolicyConfig {
  limit_type?: LimitTypeEnum;
  tres_billing_enabled?: boolean;
  carryover_factor?: number;
  grace_ratio?: number;
  carryover_enabled?: boolean;
  raw_usage_reset?: boolean;
  apply_to_all?: boolean;
  actions?: string[];
  period?: number;
}

interface PlanAllocation {
  planName: string;
  components: {
    name: string;
    type: string;
    amount: number;
    measuredUnit: string;
  }[];
}

interface Props {
  resolve: {
    config: SlurmPolicyConfig;
    planAllocations: PlanAllocation[];
  };
}

const getPeriodLabel = (period: number): string =>
  Object.values(policyPeriodOptions).find((option) => option.value === period)
    ?.label ?? String(period);

const limitTypeLabels: Record<string, string> = {
  GrpTRESMins: 'GrpTRESMins',
  MaxTRESMins: 'MaxTRESMins',
  GrpTRES: 'GrpTRES',
  none: translate('None (policy sets no limit)'),
};

const getGracePercent = (graceRatio: number): number =>
  Math.round((1 + graceRatio) * 100);

const generateEndToEndFlowDiagram = (config: SlurmPolicyConfig): string => {
  const carryoverEnabled = config.carryover_enabled ?? false;
  const gracePercent = getGracePercent(config.grace_ratio ?? 0.2);

  return `
flowchart TB
    subgraph trigger["1. Trigger"]
        A[ComponentUsage created/updated] --> B[Django post_save signal]
        B --> C[Celery task queued]
        A2["Daily check of paused/<br/>downscaled resources"] --> C
    end
    subgraph evaluation["2. Evaluation"]
        C --> D["Get base allocation<br/>from resource limits"]
        D --> E{Carryover enabled?}
        E -->|Yes| F[Apply carryover factor]
        E -->|No| G[Use base allocation]
        F & G --> H["Calculate billing-weighted<br/>usage percentage"]
    end
    subgraph decision["3. Decision"]
        H --> I{Usage level?}
        I -->|"&ge; ${gracePercent}%"| J[Pause resource]
        I -->|"&ge; 100%"| K[Downscale resource]
        I -->|"&ge; 80%"| L["Notify owners<br/>(once per period)"]
        I -->|"Below thresholds"| M[Lift pause / downscale]
    end
    subgraph execution["4. Execution"]
        J & K & M --> N{Paused or downscaled<br/>state changed?}
        N -->|Yes| R["Resource update:<br/>site agent switches QoS"]
        N -->|Yes| O["Send periodic settings via STOMP<br/>(TRES limits, usage reset)"]
        S["Every 10 minutes:<br/>send settings that changed"] --> O
        O --> P[Site agent runs sacctmgr commands]
        P --> Q[Report result back to Waldur]
    end

    style E fill:${carryoverEnabled ? 'var(--status-success-bg-strong)' : 'var(--status-danger-bg-strong)'},color:var(--text-primary)
`;
};

const generateUsageCalculationDiagram = (config: SlurmPolicyConfig): string => {
  const carryoverEnabled = config.carryover_enabled ?? false;
  const carryoverPct = config.carryover_factor ?? 50;

  return `
flowchart LR
    A["Base allocation<br/>(from resource limits)"] --> B{Carryover?}
    B -->|"Carryover factor: ${carryoverPct}%"| C["unused = max(0, base &minus; prev_usage)"]
    C --> D["cap = ${carryoverPct}% &times; base"]
    D --> E["carryover = min(unused, cap)"]
    E --> F["Total = base + carryover"]
    B -->|Disabled| F
    F --> G["Usage % = current_usage / total &times; 100"]

    style B fill:${carryoverEnabled ? 'var(--status-success-bg-strong)' : 'var(--status-danger-bg-strong)'},color:var(--text-primary)
`;
};

const generateSiteAgentDiagram = (): string => `
sequenceDiagram
    participant W as Waldur MasterMind
    participant S as STOMP Broker
    participant A as Site Agent
    participant SLURM as SLURM Cluster

    W->>S: Publish resource_periodic_limits message
    S->>A: Deliver message
    A->>SLURM: Set TRES limits, RawUsage=0
    SLURM-->>A: Command result
    A->>W: POST /report-command-result/
    W->>W: Update evaluation log
    W->>S: Publish resource update (paused / downscaled)
    S->>A: Deliver message
    A->>SLURM: Switch account QoS
`;

const PreviewCommands: FC<{ config: SlurmPolicyConfig }> = ({ config }) => {
  const params = useMemo(
    () => ({
      allocation: 1000,
      grace_ratio: config.grace_ratio ?? 0.2,
      previous_usage: 600,
      carryover_factor: config.carryover_factor ?? 50,
      carryover_enabled: config.carryover_enabled ?? true,
      limit_type: config.limit_type ?? 'GrpTRESMins',
    }),
    [
      config.grace_ratio,
      config.carryover_factor,
      config.carryover_enabled,
      config.limit_type,
    ],
  );

  const { data, isLoading, error } = useQuery({
    queryKey: ['slurm-policy-preview-commands', params],
    queryFn: async () => {
      const response = await marketplaceSlurmPeriodicUsagePoliciesPreviewImpact(
        {
          body: params,
        },
      );
      return response.data;
    },
    staleTime: FAST_STALE_TIME,
  });

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (error || !data?.preview_commands?.length) {
    return (
      <p className="text-quaternary italic">
        {translate('Preview commands are not available.')}
      </p>
    );
  }

  return (
    <TableBlock>
      <SimpleTable
        rows={data.preview_commands}
        rowKey="command"
        columns={[
          {
            title: translate('Type'),
            render: ({ row }) => (
              <Badge variant="secondary" size="sm" shape="pill" tone="outline">
                {row.type}
              </Badge>
            ),
          },
          {
            title: translate('Description'),
            render: ({ row }) => row.description,
          },
          {
            title: translate('Shell command'),
            render: ({ row }) => <Code className="text-xs">{row.command}</Code>,
          },
        ]}
      />
    </TableBlock>
  );
};

export const SlurmPolicySummaryDialog: FC<Props> = ({ resolve }) => {
  const { config, planAllocations } = resolve;
  const gracePercent = getGracePercent(config.grace_ratio ?? 0.2);
  const actions = config.actions ?? [];
  const limitType =
    limitTypeLabels[config.limit_type ?? 'GrpTRESMins'] ?? config.limit_type;
  const writesNoLimit = config.limit_type === 'none';
  const carryoverPct = config.carryover_factor ?? 50;
  const carryoverRatio = carryoverPct / 100;

  // Example values for the numerical walkthrough
  const exBase = 1000;
  const exPrevUsage = 600;
  const exUnused = Math.max(0, exBase - exPrevUsage);
  const exCap = carryoverRatio * exBase;
  const exCarryover = Math.min(exUnused, exCap);
  const exTotal = exBase + exCarryover;
  const exCurrentUsage = 700;
  const exUsagePercent = (exCurrentUsage / exTotal) * 100;

  const thresholds = [
    {
      threshold: translate('Notification'),
      condition: translate('Usage {sign} 80%', { sign: '\u2265' }),
      action: translate('Notify organization owners (once per period)'),
      setting: 'notify_organization_owners',
    },
    {
      threshold: translate('Downscale'),
      condition: translate('Usage {sign} 100%', { sign: '\u2265' }),
      action: translate('Downscale resource (QoS slowdown)'),
      setting: 'request_slurm_resource_downscaling',
    },
    {
      threshold: translate('Pause'),
      condition: translate('Usage {sign} {percent}%', {
        sign: '\u2265',
        percent: gracePercent,
      }),
      action: translate('Pause resource (QoS blocked)'),
      setting: 'request_slurm_resource_pausing',
    },
    {
      threshold: translate('Recovery'),
      condition: translate(
        'Usage below {percent}% (pause) or below 100% (downscale)',
        { percent: gracePercent },
      ),
      action: translate(
        'Lift pause/downscale, unless another reason still holds the pause',
      ),
      setting: null,
    },
  ];

  const configSummary = [
    {
      label: translate('Period'),
      value: getPeriodLabel(config.period ?? 3),
    },
    { label: translate('Limit type'), value: limitType },
    {
      label: translate('Grace ratio'),
      value: `${config.grace_ratio ?? 0.2} (${gracePercent}%)`,
    },
    {
      label: translate('Carryover'),
      value: propVal.boolean(!!config.carryover_enabled, ENABLED_BADGE),
    },
    {
      label: translate('Carryover factor'),
      value: `${carryoverPct}%`,
    },
    {
      label: translate('TRES billing'),
      value: propVal.boolean(!!config.tres_billing_enabled, ENABLED_BADGE),
    },
    {
      label: translate('Reset usage'),
      value: propVal.boolean(!!config.raw_usage_reset, ENABLED_BADGE),
    },
    {
      label: translate('Apply to all'),
      value: propVal.boolean(!!config.apply_to_all, { display: 'badge' }),
    },
  ];

  return (
    <ModalDialog
      title={translate('How SLURM periodic usage policy works')}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      <div className="flex flex-col gap-6">
        <DialogSection
          title={translate('End-to-end flow')}
          description={translate(
            'When component usage is reported, the system evaluates the policy for that resource and takes action based on configured thresholds. A daily check also re-evaluates paused or downscaled resources so a restriction from the previous period is lifted when a new period starts.',
          )}
        >
          <Card bordered className="p-3">
            <MermaidChart
              code={generateEndToEndFlowDiagram(config)}
              className="text-center"
            />
          </Card>
        </DialogSection>

        <DialogSection
          title={translate('Base allocation')}
          description={translate(
            'The base allocation for each TRES component is read from the resource limits (set when the resource is ordered or its limits are changed). Each offering can define multiple components (e.g. cpu, mem, gpu). SLURM limits are set per component, but the usage percentage that drives actions is a single value: allocation and usage are each summed across components using the TRES billing weights.',
          )}
        >
          {planAllocations.length > 0 ? (
            <TableBlock>
              <SimpleTable
                rows={planAllocations.flatMap((plan) =>
                  plan.components.map((comp, idx) => ({
                    uuid: `${plan.planName}-${idx}`,
                    // The plan is named once, on its first component.
                    planName: idx === 0 ? plan.planName : '',
                    ...comp,
                  })),
                )}
                columns={[
                  {
                    title: translate('Plan'),
                    render: ({ row }) => row.planName,
                  },
                  {
                    title: translate('Component'),
                    render: ({ row }) => row.name,
                  },
                  {
                    title: translate('Type'),
                    render: ({ row }) => (
                      <Code className="text-xs">{row.type}</Code>
                    ),
                  },
                  {
                    title: translate('Amount'),
                    render: ({ row }) =>
                      `${row.amount.toLocaleString()} ${row.measuredUnit}`,
                  },
                ]}
              />
            </TableBlock>
          ) : (
            <p className="text-quaternary italic">
              {translate('No plans with components found for this offering.')}
            </p>
          )}
        </DialogSection>

        <DialogSection
          title={translate('Usage calculation')}
          description={translate(
            "Usage percentage is calculated by comparing consumption in the current period against the total available allocation, which may include carryover from the previous period. The period follows the limit period of the offering's limit-based components; the policy period is used only when none is set.",
          )}
        >
          <Card bordered className="p-3">
            <MermaidChart
              code={generateUsageCalculationDiagram(config)}
              className="text-center"
            />
          </Card>
        </DialogSection>

        <DialogSection
          headingLevel={5}
          title={translate('Carryover formula')}
          description={translate(
            'When carryover is enabled, unused allocation from the previous period carries over, capped at {pct}% of the base allocation:',
            { pct: carryoverPct },
          )}
        >
          <PreBlock
            size="xs"
            lines={[
              `unused    = max(0, base − previous_usage)`,
              `cap       = ${carryoverPct}% × base`,
              `carryover = min(unused, cap)`,
              `total     = base + carryover`,
            ]}
          />
        </DialogSection>

        <DialogSection
          headingLevel={5}
          title={translate('Numerical example with current settings')}
          description={translate(
            'Given base allocation of {base} Nh, previous usage of {prev} Nh, and current usage of {current} Nh:',
            {
              base: exBase,
              prev: exPrevUsage,
              current: exCurrentUsage,
            },
          )}
        >
          <PropertyList>
            <PropertyItem
              label={translate('Unused from previous period')}
              value={`max(0, ${exBase} − ${exPrevUsage}) = ${exUnused.toFixed(0)} Nh`}
            />
            <PropertyItem
              label={translate('Carryover cap')}
              value={`${carryoverPct}% × ${exBase} = ${exCap.toFixed(0)} Nh`}
            />
            <PropertyItem
              label={translate('Carryover')}
              value={`min(${exUnused.toFixed(0)}, ${exCap.toFixed(0)}) = ${exCarryover.toFixed(0)} Nh`}
            />
            <PropertyItem
              label={translate('Total allocation')}
              value={`${exBase} + ${exCarryover.toFixed(0)} = ${exTotal.toFixed(0)} Nh`}
            />
            <PropertyItem
              label={translate('Usage percentage')}
              value={`${exCurrentUsage} / ${exTotal.toFixed(0)} × 100 = ${exUsagePercent.toFixed(1)}%`}
            />
            <PropertyItem
              label={translate('Result')}
              value={
                exUsagePercent < 80 ? (
                  <Badge variant="success" shape="pill" tone="outline">
                    {translate('No action')}
                  </Badge>
                ) : exUsagePercent < 100 ? (
                  <Badge variant="warning" shape="pill" tone="outline">
                    {translate('Notification threshold')}
                  </Badge>
                ) : exUsagePercent < gracePercent ? (
                  <Badge variant="danger" shape="pill" tone="outline">
                    {translate('Downscale threshold')}
                  </Badge>
                ) : (
                  <Badge variant="danger" shape="pill" tone="outline">
                    {translate('Pause threshold')}
                  </Badge>
                )
              }
            />
          </PropertyList>
        </DialogSection>

        <DialogSection
          title={translate('Action thresholds')}
          description={translate(
            'Actions are triggered when usage crosses these thresholds. Each action can be independently enabled or disabled. A resource is also paused while its project is in a grace period.',
          )}
        >
          <AlertItem
            variant="info"
            type="floating"
            className="mb-3"
            title={translate('Carryover vs Grace ratio')}
            body={
              <>
                <p className="mb-1.5">
                  <strong>{translate('Carryover factor')}</strong> (
                  {carryoverPct}
                  %):{' '}
                  {translate(
                    'Increases the total allocation at the start of a period by adding unused capacity from the previous period (capped at {pct}% of the base). This gives users a larger budget to work with.',
                    { pct: carryoverPct },
                  )}
                </p>
                <p className="mb-0">
                  <strong>{translate('Grace ratio')}</strong> (
                  {config.grace_ratio ?? 0.2}):{' '}
                  {translate(
                    'Allows temporary overconsumption beyond the total allocation before the resource is fully blocked. At 100% usage the resource is downscaled (slowed down), but it is not paused until {percent}%. The SLURM limit itself is also set at {percent}% of the allocation. This is an overdraft buffer, not extra allocation.',
                    { percent: gracePercent },
                  )}
                </p>
              </>
            }
          />
          <TableBlock>
            <SimpleTable
              rows={thresholds}
              rowKey="threshold"
              columns={[
                {
                  title: translate('Threshold'),
                  render: ({ row }) => row.threshold,
                },
                {
                  title: translate('Condition'),
                  render: ({ row }) => row.condition,
                },
                {
                  title: translate('Action'),
                  render: ({ row }) => row.action,
                },
                {
                  title: translate('Status'),
                  render: ({ row }) => {
                    const isEnabled =
                      row.setting === null || actions.includes(row.setting);
                    return (
                      <Badge
                        variant={isEnabled ? 'success' : 'neutral'}
                        shape="pill"
                        tone="outline"
                      >
                        {isEnabled
                          ? translate('Enabled')
                          : translate('Disabled')}
                      </Badge>
                    );
                  },
                },
              ]}
            />
          </TableBlock>
        </DialogSection>

        <DialogSection
          title={translate('SLURM commands generated')}
          description={
            writesNoLimit
              ? translate(
                  'The site agent executes sacctmgr commands on the SLURM cluster: it resets RawUsage on the first sync of a new period when usage reset is enabled (never for a total period). The policy writes no TRES limit and enforces the budget by switching the QoS when the resource is paused, downscaled or restored. SLURM still enforces the limit the site agent set when the resource was created or its limits changed, which has no grace or carryover.',
                )
              : translate(
                  'The site agent executes sacctmgr commands on the SLURM cluster to enforce the policy: it sets the {limitType} limits on the resource account, and resets RawUsage on the first sync of a new period when usage reset is enabled (never for a total period). Settings that already match the cluster are skipped. The QoS is switched separately when the resource is paused, downscaled or restored.',
                  { limitType },
                )
          }
        >
          <PreviewCommands config={config} />
        </DialogSection>

        <DialogSection
          title={translate('Site agent communication')}
          description={translate(
            'Waldur communicates with the SLURM cluster through a STOMP message broker and the site agent. The site agent must run in event processing mode with STOMP and periodic limits enabled for this offering; otherwise no settings are sent.',
          )}
        >
          <Card bordered className="p-3">
            <MermaidChart
              code={generateSiteAgentDiagram()}
              className="text-center"
            />
          </Card>
        </DialogSection>

        <DialogSection
          title={translate('Multiple offerings on same SLURM cluster')}
          description={translate(
            'Each Waldur resource maps to its own SLURM account, so when multiple Waldur offerings target the same SLURM cluster, their resources use separate accounts. SLURM uses a hierarchical Fair Tree algorithm where usage propagates up the account tree.',
          )}
        >
          <TableBlock>
            <SimpleTable
              rowKey="aspect"
              rows={[
                {
                  aspect: translate('Fairshare'),
                  behavior: translate(
                    'The policy does not set fairshare. Shares stay as the site configures them; SLURM compares them only between sibling accounts under the same parent.',
                  ),
                },
                {
                  aspect: translate('TRES limits'),
                  behavior: writesNoLimit
                    ? translate(
                        'The policy writes no TRES limit. The limit the site agent sets when a resource is created or its limits change stays on the account and is enforced by SLURM, without grace or carryover.',
                      )
                    : translate(
                        '{limitType} is enforced per account. Each offering controls the limits of its own resource accounts independently.',
                        { limitType },
                      ),
                },
                {
                  aspect: translate('QoS'),
                  behavior: translate(
                    'QoS is set per account, using the default, downscaled and paused QoS names configured in the site agent for the offering (for example normal, slowdown, blocked). Different accounts can be in different QoS states simultaneously.',
                  ),
                },
                {
                  aspect: translate('Usage tracking'),
                  behavior: translate(
                    'SLURM raw usage is per-account but propagates to parent accounts. RawUsage=0 resets only the target account.',
                  ),
                },
              ]}
              columns={[
                {
                  title: translate('Aspect'),
                  className: 'whitespace-nowrap',
                  render: ({ row }) => row.aspect,
                },
                {
                  title: translate('Behavior'),
                  render: ({ row }) => row.behavior,
                },
              ]}
            />
          </TableBlock>
        </DialogSection>

        <DialogSection title={translate('Current configuration summary')}>
          <PropertyList>
            {configSummary.map((row) => (
              <PropertyItem
                key={row.label}
                label={row.label}
                value={row.value}
              />
            ))}
          </PropertyList>
        </DialogSection>
      </div>
    </ModalDialog>
  );
};
