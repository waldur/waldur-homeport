import { FC } from 'react';
import { AgentIdentity } from 'waldur-js-client';

import {
  Badge,
  BadgeVariant,
  Code,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
} from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import { ExpandableContainer } from '@/table/ExpandableContainer';

import { AgentConfigurationStatusSection } from './AgentConfigurationStatusTable';
import { AgentQueuesTable } from './AgentQueuesTable';
import { useAgentConnectionStats } from './useAgentConnectionStats';

interface AgentIdentityExpandableRowProps {
  row: AgentIdentity;
}

const getStateBadgeVariant = (state: string): BadgeVariant => {
  switch (state) {
    case 'Active':
      return 'success';
    case 'Idle':
      return 'warning';
    case 'Error':
      return 'danger';
    default:
      return 'neutral';
  }
};

const EVENT_PROCESS_MODE = 'event_process';

// An agent whose services all poll the API (order processing, membership
// sync, reporting) never registers an event queue: that is not a fault. A
// service registered without a mode may process events, so it keeps the
// warning.
const isPollingOnly = (services: AgentIdentity['services']) =>
  services?.length > 0 &&
  services.every(
    (service) => service.mode && service.mode !== EVENT_PROCESS_MODE,
  );

const EventDeliverySection: FC<{
  agentUuid: string;
  services: AgentIdentity['services'];
}> = ({ agentUuid, services }) => {
  const { data, isLoading, isError } = useAgentConnectionStats();
  const agent = data?.agents.find((a) => a.uuid === agentUuid);
  const queues = agent?.queues ?? [];
  const hasConsumerQueue = queues.some((q) => q.kind === 'consumer');
  const pollingOnly = queues.length === 0 && isPollingOnly(services);

  return (
    <>
      <h6 className="mb-2.5 flex items-center gap-1.5">
        {translate('Event delivery')}
        {!isLoading && !isError && (
          <Badge
            variant={
              hasConsumerQueue
                ? 'primary'
                : queues.length > 0 || pollingOnly
                  ? 'secondary'
                  : 'warning'
            }
            shape="pill"
            tone="outline"
          >
            {hasConsumerQueue
              ? translate('Unified consumer')
              : queues.length > 0
                ? translate('Legacy subscriptions')
                : pollingOnly
                  ? translate('Polling only')
                  : translate('No queue found')}
          </Badge>
        )}
      </h6>
      {isLoading ? (
        <LoadingSpinner />
      ) : isError ? (
        <p className="text-quaternary">
          {translate('Unable to load connection data')}
        </p>
      ) : queues.length > 0 ? (
        // useTable ignores a changed fetchData under the same table id, so
        // remount when the connection-stats snapshot changes.
        <AgentQueuesTable
          key={JSON.stringify(queues)}
          agentUuid={agentUuid}
          queues={queues}
        />
      ) : pollingOnly ? (
        <p className="text-quaternary">
          {translate(
            'No service of this agent processes events: it polls the API on a schedule, so it needs no event queue.',
          )}
        </p>
      ) : (
        <p className="text-quaternary">
          {translate(
            'No event queue for this agent was found in RabbitMQ. Either the agent has not registered one, or the broker statistics could not be read.',
          )}
        </p>
      )}
    </>
  );
};

export const AgentIdentityExpandableRow: FC<
  AgentIdentityExpandableRowProps
> = ({ row }) => {
  return (
    <ExpandableContainer>
      <div className="mb-3">
        <EventDeliverySection agentUuid={row.uuid} services={row.services} />
      </div>
      <div className="mb-3">
        <AgentConfigurationStatusSection identityUuid={row.uuid} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5">
        <div>
          <h6 className="mb-2.5">{translate('Configuration')}</h6>
          {row.config_file_content ? (
            <pre className="bg-tertiary dark:bg-quaternary p-2.5 rounded-lg overflow-auto max-h-50">
              {row.config_file_content}
            </pre>
          ) : (
            <p className="text-quaternary">
              {translate('No configuration content available')}
            </p>
          )}
          {row.dependencies &&
            Array.isArray(row.dependencies) &&
            row.dependencies.length > 0 && (
              <>
                <h6 className="mt-3 mb-1.5">{translate('Dependencies')}</h6>
                <ul className="list-unstyled text-quaternary mb-0">
                  {row.dependencies.map(
                    (
                      dep: { package?: string; version?: string } | string,
                      index: number,
                    ) => (
                      <li key={index}>
                        <Code>
                          {typeof dep === 'string'
                            ? dep
                            : `${dep.package || 'unknown'}==${dep.version || 'unknown'}`}
                        </Code>
                      </li>
                    ),
                  )}
                </ul>
              </>
            )}
        </div>
        <div>
          <h6 className="mb-2.5">{translate('Services')}</h6>
          {row.services && row.services.length > 0 ? (
            <Table density="compact">
              <TableHeader>
                <TableRow>
                  <TableHead>{translate('Name')}</TableHead>
                  <TableHead>{translate('Mode')}</TableHead>
                  <TableHead>{translate('State')}</TableHead>
                  <TableHead>{translate('Created')}</TableHead>
                  <TableHead>
                    <Tooltip
                      label={translate(
                        'When the service last reported to Waldur: polling services on every cycle, event-driven ones with each event they handle. Also set when Waldur marks a service idle, 10 minutes after its last run.',
                      )}
                    >
                      <span>{translate('Last activity')}</span>
                    </Tooltip>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {row.services.map((service) => (
                  <TableRow key={service.uuid}>
                    <TableCell>{service.name}</TableCell>
                    <TableCell>{service.mode || DASH_ESCAPE_CODE}</TableCell>
                    <TableCell>
                      <Badge
                        variant={getStateBadgeVariant(service.state)}
                        shape="pill"
                        tone="outline"
                      >
                        {service.state}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatDateTime(service.created)}</TableCell>
                    <TableCell>
                      {service.modified
                        ? formatDateTime(service.modified)
                        : DASH_ESCAPE_CODE}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-quaternary">
              {translate('No services registered')}
            </p>
          )}
        </div>
      </div>
    </ExpandableContainer>
  );
};
