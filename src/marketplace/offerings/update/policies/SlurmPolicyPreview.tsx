import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import {
  LimitTypeEnum,
  Resource,
  marketplaceSlurmPeriodicUsagePoliciesPreviewImpact,
  SlurmPolicyDateProjectionStatusEnum,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BadgeVariant,
  Card,
  Code,
  DeltaValue,
  DialogSection,
  FormText,
  Progress,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { SECOND } from '@/core/constants';
import { formatDate, formatDateTime } from '@/core/dateUtils';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import { SimpleTable } from '@/table/SimpleTable';

interface ThresholdVisualizationProps {
  allocation: number;
  notificationThreshold: number;
  slowdownThreshold: number;
  blockedThreshold: number;
  graceRatio: number;
  currentUsage?: number;
}

/**
 * Usage on a bar up to the blocked threshold, coloured by the zone it is in,
 * and the zones named by a badge each under it.
 */
const ThresholdVisualization: FC<ThresholdVisualizationProps> = ({
  allocation,
  notificationThreshold,
  slowdownThreshold,
  blockedThreshold,
  graceRatio,
  currentUsage,
}) => {
  // One badge per zone of the bar, in the zone's colour, as Resources &
  // users names its segments; the thresholds and their QoS are in the text.
  const thresholds = [
    {
      key: 'normal',
      label: translate('Normal'),
      text: translate('below {value}', {
        value: `${notificationThreshold.toLocaleString()} (80%)`,
      }),
      variant: 'success' as const,
    },
    {
      key: 'notification',
      label: translate('Notification'),
      text: translate('from {value}', {
        value: `${notificationThreshold.toLocaleString()} (80%)`,
      }),
      variant: 'warning' as const,
    },
    {
      key: 'grace',
      label: `${translate('Grace')} · ${translate('Slowdown QoS')}`,
      text: translate('from {value}', {
        value: `${slowdownThreshold.toLocaleString()} (100%)`,
      }),
      variant: 'danger' as const,
    },
    {
      key: 'blocked',
      label: translate('Blocked QoS'),
      text: translate('from {value}', {
        value: `${blockedThreshold.toLocaleString()} (${((1 + graceRatio) * 100).toFixed(0)}%)`,
      }),
      variant: 'danger' as const,
    },
  ];
  const zones = [
    { value: notificationThreshold, variant: 'success' as const },
    {
      value: slowdownThreshold - notificationThreshold,
      variant: 'warning' as const,
    },
    { value: blockedThreshold - slowdownThreshold, variant: 'danger' as const },
  ];
  // The zone the usage is in colours the bar, so it shows where it stands.
  const usageVariant =
    currentUsage === undefined || currentUsage < notificationThreshold
      ? 'success'
      : currentUsage < slowdownThreshold
        ? 'warning'
        : 'danger';
  return (
    <DialogSection title={translate('Threshold Visualization')}>
      {currentUsage !== undefined ? (
        <Progress
          max={blockedThreshold}
          value={Math.min(currentUsage, blockedThreshold)}
          variant={usageVariant}
          label={translate('Current Usage')}
          caption={translate(
            '{used} of {allocation} units used ({percent}%).',
            {
              used: currentUsage.toLocaleString(),
              allocation: allocation.toLocaleString(),
              percent: ((currentUsage / allocation) * 100).toFixed(0),
            },
          )}
        />
      ) : (
        <Progress
          max={blockedThreshold}
          label={translate('Threshold Visualization')}
          caption={translate('Allocation: {allocation} units', {
            allocation: allocation.toLocaleString(),
          })}
          segments={zones.map((zone) => ({
            value: zone.value,
            variant: zone.variant,
          }))}
        />
      )}
      <div className="flex flex-wrap gap-1.5">
        {thresholds.map(({ key, label, text, variant }) => (
          <Badge key={key} variant={variant}>
            {label}: {text}
          </Badge>
        ))}
      </div>
    </DialogSection>
  );
};

interface CarryoverDetailsProps {
  previousUsage: number;
  carryoverFactor: number;
  unused: number;
  carryoverCap: number;
  carryover: number;
}

const CarryoverDetails: FC<CarryoverDetailsProps> = ({
  previousUsage,
  carryoverFactor,
  unused,
  carryoverCap,
  carryover,
}) => (
  <DialogSection
    title={translate('Carryover Calculation')}
    description={translate('Formula: carryover = min(unused, {pct}% × base)', {
      pct: carryoverFactor,
    })}
  >
    <PropertyList>
      <PropertyItem
        label={translate('Previous Usage')}
        value={propVal.number(previousUsage)}
      />
      <PropertyItem
        label={translate('Carryover Factor')}
        value={<Badge variant="neutral">{carryoverFactor}%</Badge>}
      />
      <PropertyItem
        label={translate('Unused')}
        value={propVal.number(unused)}
      />
      <PropertyItem
        label={translate('Carryover Cap')}
        value={propVal.number(carryoverCap)}
      />
      <PropertyItem
        label={translate('Carryover')}
        value={
          <DeltaValue
            value={carryover}
            format={(abs) => abs.toLocaleString()}
            as="badge"
          />
        }
      />
    </PropertyList>
  </DialogSection>
);

interface CarryoverInfoProps {
  baseAllocation: number;
  unusedCarryover: number;
  totalAllocation: number;
  carryoverEnabled: boolean;
}

const CarryoverInfo: FC<CarryoverInfoProps> = ({
  baseAllocation,
  unusedCarryover,
  totalAllocation,
  carryoverEnabled,
}) => {
  if (!carryoverEnabled) {
    return (
      <DialogSection
        title={translate('Carryover')}
        description={translate(
          'Carryover is disabled. Unused allocation will not carry over to the next period.',
        )}
      />
    );
  }

  return (
    <DialogSection title={translate('Allocation')}>
      <PropertyList>
        <PropertyItem
          label={translate('Base Allocation')}
          value={propVal.number(baseAllocation)}
        />
        {unusedCarryover > 0 && (
          <PropertyItem
            label={translate('Unused Carryover')}
            value={
              <DeltaValue
                value={unusedCarryover}
                format={(abs) => abs.toLocaleString()}
                as="badge"
              />
            }
          />
        )}
        <PropertyItem
          label={translate('Total Allocation')}
          value={propVal.number(totalAllocation)}
        />
      </PropertyList>
    </DialogSection>
  );
};

interface DateProjection {
  days: number | null;
  date: string | null;
  status: SlurmPolicyDateProjectionStatusEnum;
}

interface DateProjectionsProps {
  projections: {
    notification: DateProjection;
    slowdown: DateProjection;
    blocked: DateProjection;
  };
  currentQosStatus?: string;
}

const getProjectionText = (projection: DateProjection) => {
  if (projection.status === 'exceeded') {
    return translate('Already exceeded');
  }
  if (projection.status === 'never') {
    return translate('Never at current rate');
  }
  return projection.date
    ? `${formatDate(projection.date)} (${translate('{days} days', { days: projection.days })})`
    : translate('Unknown');
};

const getQosStatusBadge = (
  status: string,
): { label: string; variant: BadgeVariant } => {
  const badges: Record<string, { label: string; variant: BadgeVariant }> = {
    normal: { label: translate('Normal'), variant: 'success' },
    notification: {
      label: translate('Notification Sent'),
      variant: 'warning',
    },
    downscaled: { label: translate('Slowdown QoS'), variant: 'warning' },
    paused: { label: translate('Blocked QoS'), variant: 'danger' },
    slowdown: { label: translate('Slowdown QoS'), variant: 'warning' },
    blocked: { label: translate('Blocked QoS'), variant: 'danger' },
  };
  return badges[status] || { label: status, variant: 'neutral' };
};

const DateProjections: FC<DateProjectionsProps> = ({
  projections,
  currentQosStatus,
}) => (
  <DialogSection
    title={translate('Date Projections')}
    description={translate(
      'Projections are based on average daily usage rate. Actual dates may vary.',
    )}
  >
    <PropertyList>
      {currentQosStatus && (
        <PropertyItem
          label={translate('Current QoS Status')}
          // One badge: the share of the allocation is under the usage bar.
          value={
            <Badge variant={getQosStatusBadge(currentQosStatus).variant}>
              {getQosStatusBadge(currentQosStatus).label}
            </Badge>
          }
        />
      )}
      <PropertyItem
        label={translate('Notification threshold')}
        value={getProjectionText(projections.notification)}
      />
      <PropertyItem
        label={translate('Slowdown threshold')}
        value={getProjectionText(projections.slowdown)}
      />
      <PropertyItem
        label={translate('Blocked threshold')}
        value={getProjectionText(projections.blocked)}
      />
    </PropertyList>
  </DialogSection>
);

type PreviewData = Awaited<
  ReturnType<typeof marketplaceSlurmPeriodicUsagePoliciesPreviewImpact>
>['data'];
type PreviewCommand = NonNullable<PreviewData['preview_commands']>[number];
type CommandHistoryEntry = NonNullable<PreviewData['command_history']>[number];

interface SlurmPolicyFormValues {
  limit_type?: LimitTypeEnum;
  grace_ratio?: number;
  carryover_factor?: number;
  carryover_enabled?: boolean;
}

interface SlurmPolicyPreviewProps {
  allocation?: number;
  formValues: SlurmPolicyFormValues;
  resource?: Resource | null;
}

export const SlurmPolicyPreview: FC<SlurmPolicyPreviewProps> = ({
  allocation = 1000,
  formValues,
  resource,
}) => {
  // Build preview request from form values
  const previewParams = useMemo(
    () => ({
      allocation,
      grace_ratio: formValues.grace_ratio ?? 0.2,
      previous_usage: 500, // Example previous usage for preview
      carryover_factor: formValues.carryover_factor ?? 50,
      carryover_enabled: formValues.carryover_enabled ?? true,
      limit_type: formValues.limit_type ?? 'GrpTRESMins',
      resource_uuid: resource?.uuid,
    }),
    [
      allocation,
      formValues.limit_type,
      formValues.grace_ratio,
      formValues.carryover_factor,
      formValues.carryover_enabled,
      resource?.uuid,
    ],
  );

  const {
    data: preview,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['slurm-policy-preview', previewParams],
    queryFn: async () => {
      const response = await marketplaceSlurmPeriodicUsagePoliciesPreviewImpact(
        {
          body: previewParams,
        },
      );
      return response.data;
    },
    staleTime: 5 * SECOND,
  });

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (error || !preview) {
    return (
      <div className="text-quaternary">
        {translate(
          'Preview not available. Configure the policy to see impact calculations.',
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {resource && (
        <AlertItem
          variant="info"
          type="floating"
          title={
            <>
              {translate('Resource')}: {resource.name || resource.uuid}
            </>
          }
          body={
            preview.current_usage !== undefined && (
              <>
                {translate('Current Usage')}:{' '}
                {preview.current_usage.toLocaleString()}
                {preview.daily_usage_rate !== undefined &&
                  preview.daily_usage_rate > 0 &&
                  ` (${preview.daily_usage_rate.toFixed(2)} ${translate('per day avg')})`}
              </>
            )
          }
        />
      )}

      <ThresholdVisualization
        allocation={preview.effective_allocation}
        notificationThreshold={preview.thresholds.notification_threshold}
        slowdownThreshold={preview.thresholds.slowdown_threshold}
        blockedThreshold={preview.thresholds.blocked_threshold}
        graceRatio={preview.grace_ratio}
        currentUsage={preview.current_usage}
      />

      {preview.date_projections && (
        <DateProjections
          projections={preview.date_projections}
          currentQosStatus={
            resource
              ? resource.paused
                ? 'paused'
                : resource.downscaled
                  ? 'downscaled'
                  : 'normal'
              : preview.current_qos_status
          }
        />
      )}

      {preview.carryover && (
        <>
          {'carryover_factor' in preview.carryover && (
            <CarryoverDetails
              previousUsage={preview.carryover.previous_usage}
              carryoverFactor={preview.carryover.carryover_factor}
              unused={preview.carryover.unused}
              carryoverCap={preview.carryover.carryover_cap}
              carryover={preview.carryover.carryover}
            />
          )}

          <CarryoverInfo
            baseAllocation={preview.carryover.base_allocation}
            unusedCarryover={preview.carryover.carryover ?? 0}
            totalAllocation={preview.carryover.total_allocation}
            carryoverEnabled={preview.carryover_enabled}
          />
        </>
      )}

      {preview.preview_commands && preview.preview_commands.length > 0 && (
        <DialogSection title={translate('Preview commands')}>
          {/* A table sharing the dialog with other sections: one border. */}
          <Card variant="table" bordered>
            <SimpleTable<PreviewCommand>
              rows={preview.preview_commands}
              rowKey="command"
              columns={[
                {
                  title: translate('Type'),
                  render: ({ row }) => (
                    <Badge variant="neutral" size="sm">
                      {row.type}
                    </Badge>
                  ),
                },
                {
                  title: translate('Description'),
                  render: ({ row }) => row.description,
                },
                {
                  title: translate('Command'),
                  render: ({ row }) => <Code>{row.command}</Code>,
                },
              ]}
            />
          </Card>
        </DialogSection>
      )}

      {preview.command_history && preview.command_history.length > 0 && (
        <DialogSection title={translate('Recent command history')}>
          <Card variant="table" bordered>
            <SimpleTable<CommandHistoryEntry>
              rows={preview.command_history}
              columns={[
                {
                  title: translate('Timestamp'),
                  render: ({ row }) => formatDateTime(row.executed_at),
                },
                {
                  title: translate('Type'),
                  render: ({ row }) => (
                    <Badge variant="neutral" size="sm">
                      {row.command_type}
                    </Badge>
                  ),
                },
                {
                  title: translate('Command'),
                  render: ({ row }) => <Code>{row.shell_command}</Code>,
                },
                {
                  title: translate('Mode'),
                  render: ({ row }) => (
                    <Badge
                      variant={
                        row.execution_mode === 'production' ? 'primary' : 'info'
                      }
                      size="sm"
                    >
                      {row.execution_mode}
                    </Badge>
                  ),
                },
                {
                  title: translate('Status'),
                  render: ({ row }) =>
                    row.success ? (
                      <Badge variant="success" size="sm">
                        {translate('OK')}
                      </Badge>
                    ) : (
                      <Badge variant="danger" size="sm">
                        {translate('Failed')}
                      </Badge>
                    ),
                },
              ]}
            />
          </Card>
        </DialogSection>
      )}

      <FormText variant="muted" className="mt-0">
        {resource
          ? translate(
              'This preview uses actual usage data from the selected resource.',
            )
          : translate(
              'This preview shows policy impact based on example values. Select a resource to see projections based on real usage.',
            )}
      </FormText>
    </div>
  );
};
