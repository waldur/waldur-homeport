import { FC } from 'react';

import { BadgeVariant } from 'waldur-ui';
import { Badge, Tooltip } from 'waldur-ui';

import { translate } from '@/i18n';

import type { RmqQueueStats } from './api';

type QueueHealthStatus =
  'healthy' | 'unknown' | 'warning' | 'alert' | 'critical';

type QueueCounts = Pick<RmqQueueStats, 'messages' | 'consumers'>;

/**
 * Whether a queue's consumer count is unknown. RabbitMQ without management
 * statistics (management_agent.disable_metrics_collector, on in the official
 * image) lists queues with no consumer count, which the API gives as null:
 * not "no consumers".
 */
export const consumersUnknown = (consumers: number | null | undefined) =>
  consumers === null || consumers === undefined;

export const getQueueHealth = (queue: QueueCounts): QueueHealthStatus => {
  if (consumersUnknown(queue.consumers)) return 'unknown';
  if (queue.consumers > 0) return 'healthy';
  if (queue.messages < 1000) return 'warning';
  if (queue.messages < 10000) return 'alert';
  return 'critical';
};

// Worst first. An unknown queue is not known to be wrong: it ranks below
// every problem and only above healthy.
const SEVERITY: QueueHealthStatus[] = [
  'critical',
  'alert',
  'warning',
  'unknown',
];

export const getVhostHealth = (queues: QueueCounts[]): QueueHealthStatus => {
  const statuses = queues.map(getQueueHealth);
  return SEVERITY.find((status) => statuses.includes(status)) ?? 'healthy';
};

const getHealthConfig = (): Record<
  QueueHealthStatus,
  { variant: BadgeVariant; label: string; tooltip?: string }
> => ({
  healthy: { variant: 'success', label: translate('Healthy') },
  unknown: {
    variant: 'neutral',
    label: translate('Unknown'),
    tooltip: translate(
      'RabbitMQ keeps no statistics, so whether anyone reads the queue is unknown.',
    ),
  },
  warning: { variant: 'warning', label: translate('Warning') },
  alert: { variant: 'orange', label: translate('Alert') },
  critical: { variant: 'danger', label: translate('Critical') },
});

const HealthBadge: FC<{ status: QueueHealthStatus }> = ({ status }) => {
  const config = getHealthConfig()[status];
  const badge = (
    <Badge variant={config.variant} shape="pill" tone="outline">
      {config.label}
    </Badge>
  );
  return config.tooltip ? (
    <Tooltip label={config.tooltip}>
      <span>{badge}</span>
    </Tooltip>
  ) : (
    badge
  );
};

interface RabbitMQQueueHealthBadgeProps {
  queue: QueueCounts;
}

export const RabbitMQQueueHealthBadge: FC<RabbitMQQueueHealthBadgeProps> = ({
  queue,
}) => <HealthBadge status={getQueueHealth(queue)} />;

interface RabbitMQVhostHealthBadgeProps {
  queues: RmqQueueStats[];
}

export const RabbitMQVhostHealthBadge: FC<RabbitMQVhostHealthBadgeProps> = ({
  queues,
}) => <HealthBadge status={getVhostHealth(queues)} />;

/**
 * A queue's consumer count, or "Unknown" when RabbitMQ keeps no statistics.
 * `none` is shown for zero; colours are applied only when `colored`.
 */
export const ConsumerCount: FC<{
  consumers: number | null | undefined;
  none?: string;
  colored?: boolean;
}> = ({ consumers, none, colored }) => {
  if (consumersUnknown(consumers)) {
    return (
      <Tooltip
        label={translate(
          'RabbitMQ keeps no statistics, so the number of consumers is unknown.',
        )}
      >
        <span className="text-quaternary">{translate('Unknown')}</span>
      </Tooltip>
    );
  }
  const text = consumers === 0 && none ? none : String(consumers);
  if (!colored) return <>{text}</>;
  return (
    <span className={consumers > 0 ? 'text-success' : 'text-danger'}>
      {text}
    </span>
  );
};
