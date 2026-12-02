import { CheckCircleIcon, XCircleIcon } from '@phosphor-icons/react';

import {
  Badge,
  Card,
  CardContent,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { translate } from '@/i18n';

const parseHealthStatus = (status: string) => {
  if (status === 'working') {
    return { isWorking: true, message: 'OK', error: null };
  }

  // Handle error messages like "unavailable: Connection refused error"
  const parts = status.split(': ');
  const statusType = parts[0];
  const errorMessage = parts.slice(1).join(': ') || statusType;

  return {
    isWorking: false,
    message: statusType.toUpperCase(),
    error: errorMessage,
  };
};

const HealthStatusBadge = ({ status }: { status: string }) => {
  const { isWorking, message, error } = parseHealthStatus(status);
  return (
    <Badge
      variant={isWorking ? 'success' : 'danger'}
      size="sm"
      tooltip={
        error ? (
          <>
            <strong>Error:</strong> {error}
          </>
        ) : undefined
      }
    >
      {message}
    </Badge>
  );
};

interface HealthChecksProps {
  healthInfoItems: Record<string, string>;
}

export const HealthChecks = ({ healthInfoItems }: HealthChecksProps) => {
  const healthEntries = Object.entries(healthInfoItems);
  const workingCount = healthEntries.filter(
    ([, status]) => status === 'working',
  ).length;
  const totalCount = healthEntries.length;
  const allWorking = workingCount === totalCount;
  // Fill the left column first, as a reader scans down then across.
  const half = Math.ceil(totalCount / 2);
  const columns = [healthEntries.slice(0, half), healthEntries.slice(half)];

  return (
    <Card bordered className="mb-4">
      <CardContent>
        <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-secondary">
          <h3 className="mb-0">{translate('Health check')}</h3>
          <Badge
            variant={allWorking ? 'success' : 'danger'}
            size="sm"
            leftIcon={
              allWorking ? (
                <CheckCircleIcon weight="bold" />
              ) : (
                <XCircleIcon weight="bold" />
              )
            }
          >
            {workingCount}/{totalCount} {translate('services healthy')}
          </Badge>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 pt-4">
          {columns.map((entries, index) =>
            entries.length ? (
              <PropertyList
                key={index}
                variant="compact"
                className="gap-0 divide-y divide-secondary"
                labelClass="text-secondary"
              >
                {entries.map(([key, value]) => (
                  <PropertyItem
                    key={key}
                    label={key}
                    value={<HealthStatusBadge status={value} />}
                    colon
                    className="items-center py-1.5"
                  />
                ))}
              </PropertyList>
            ) : null,
          )}
        </div>
      </CardContent>
    </Card>
  );
};
