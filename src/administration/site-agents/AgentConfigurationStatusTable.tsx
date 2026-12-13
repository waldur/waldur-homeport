import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  AgentConfigurationStatus,
  marketplaceSiteAgentIdentitiesConfigurationStatusList,
} from 'waldur-js-client';

import { Badge, Code } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { SimpleTable } from '@/table/SimpleTable';

import { describeChange, shortVersion } from './agentConfigurationStatus';

const Changes: FC<{ status: AgentConfigurationStatus }> = ({ status }) => {
  if (!status.changes_known) {
    return (
      <p className="text-quaternary text-sm mb-0">
        {translate(
          'Waldur no longer keeps the version this process loaded, so the changes cannot be listed.',
        )}
      </p>
    );
  }
  if (!status.changes.length) return null;
  return (
    <ul className="list-disc ps-5 mb-0 text-sm">
      {status.changes.map((item) => (
        <li key={`${item.section}/${item.key}/${item.change}`}>
          {describeChange(item)}
        </li>
      ))}
    </ul>
  );
};

/**
 * The configuration version each process of a site agent loaded, and
 * whether Waldur now serves another one. Lists what changed since, by
 * section and key: Waldur sends no values.
 */
export const AgentConfigurationStatusTable: FC<{
  statuses: AgentConfigurationStatus[];
}> = ({ statuses }) => (
  <div data-testid="agent-configuration-status">
    <SimpleTable<AgentConfigurationStatus>
      rowKey="agent_mode"
      rows={statuses}
      columns={[
        {
          title: translate('Mode'),
          rowHeader: true,
          render: ({ row }) => row.agent_mode,
        },
        {
          title: translate('Loaded version'),
          render: ({ row }) => <Code>{shortVersion(row.loaded_version)}</Code>,
        },
        {
          title: translate('Reported'),
          render: ({ row }) => formatDateTime(row.reported_at),
        },
        {
          title: translate('Status'),
          render: ({ row }) =>
            row.restart_needed ? (
              <>
                <Badge variant="warning" shape="pill" tone="outline">
                  {translate('Restart needed')}
                </Badge>
                <div className="mt-1.5">
                  <Changes status={row} />
                </div>
              </>
            ) : (
              translate('Runs the current configuration')
            ),
        },
      ]}
    />
  </div>
);

const useAgentConfigurationStatus = (identityUuid: string) =>
  useQuery({
    queryKey: ['agent-configuration-status', identityUuid],
    queryFn: () =>
      marketplaceSiteAgentIdentitiesConfigurationStatusList({
        path: { uuid: identityUuid },
      }).then((response) => response.data),
    retry: false,
  });

/** The section of a site agent identity that shows its processes'
 * configuration versions. */
export const AgentConfigurationStatusSection: FC<{ identityUuid: string }> = ({
  identityUuid,
}) => {
  const { data, isLoading, isError } =
    useAgentConfigurationStatus(identityUuid);
  return (
    <>
      <h6 className="mb-2.5">{translate('Configuration version')}</h6>
      {isLoading ? (
        <LoadingSpinner />
      ) : isError ? (
        <p className="text-quaternary">
          {translate('Unable to load the configuration status')}
        </p>
      ) : data?.length ? (
        <AgentConfigurationStatusTable statuses={data} />
      ) : (
        <p className="text-quaternary">
          {translate(
            'No process of this agent has reported the configuration it loaded. Only an agent that reads its configuration from Waldur reports it.',
          )}
        </p>
      )}
    </>
  );
};
