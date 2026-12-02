import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';

import { Card, CardContent } from 'waldur-ui';

import { STALE_TIME } from '@/core/constants';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import {
  getBackendHealthStatus,
  isWorking,
} from '@/navigation/footer/BackendHealthStatusIndicator';

import { AdministrationProfile } from './AdministrationProfile';
import { AdminStatistics } from './AdminStatistics';
import { HealthChecks } from './HealthChecks';

export const AdministrationDashboard: FC = () => {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['HealthStatus'],
    queryFn: () => getBackendHealthStatus(),
    staleTime: STALE_TIME,
  });

  // A health check that cannot be reached is not healthy.
  const healthy = data ? isWorking(data) : error ? false : undefined;

  return (
    <>
      <AdministrationProfile healthy={healthy} />
      {data ? (
        <HealthChecks healthInfoItems={data} />
      ) : isLoading || error ? (
        <Card bordered className="mb-4">
          <CardContent>
            {isLoading ? (
              <LoadingSpinner
                helpText={translate(
                  'Checking system health status and verifying all services are operational...',
                )}
              />
            ) : (
              <LoadingErred
                message={translate('Unable to load health information')}
                loadData={refetch}
              />
            )}
          </CardContent>
        </Card>
      ) : null}
      <AdminStatistics />
    </>
  );
};
