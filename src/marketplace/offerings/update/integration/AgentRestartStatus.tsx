import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  AgentConfigurationStatus,
  AgentIdentity,
  marketplaceSiteAgentIdentitiesConfigurationStatusList,
  marketplaceSiteAgentIdentitiesList,
  ProviderOfferingDetails,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { needsRestart } from '@/administration/site-agents/agentConfigurationStatus';
import { AgentConfigurationStatusTable } from '@/administration/site-agents/AgentConfigurationStatusTable';
import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { ModalDialog } from '@/modal/ModalDialog';

interface IdentityStatus {
  identity: AgentIdentity;
  statuses: AgentConfigurationStatus[];
}

/**
 * The site agent identities of the offering, each with the configuration
 * version its processes loaded. An identity the user may not read the status
 * of, or whose processes have not reported, is left out.
 */
const useOfferingAgentStatuses = (offeringUuid: string) => {
  const { data: identities } = useQuery({
    queryKey: ['offeringAgentIdentities', offeringUuid],
    queryFn: () =>
      getAllPages((page) =>
        marketplaceSiteAgentIdentitiesList({
          query: {
            offering_uuid: offeringUuid,
            page_size: MAX_PAGE_SIZE,
            page,
          },
        }),
      ),
    retry: false,
  });
  return useQueries({
    queries: (identities ?? []).map((identity) => ({
      queryKey: ['agent-configuration-status', identity.uuid],
      queryFn: () =>
        marketplaceSiteAgentIdentitiesConfigurationStatusList({
          path: { uuid: identity.uuid },
        }).then((response) => response.data),
      retry: false,
    })),
    combine: (results): IdentityStatus[] =>
      (identities ?? [])
        .map((identity, index) => ({
          identity,
          statuses: results[index]?.data ?? [],
        }))
        .filter((item) => item.statuses.length > 0),
  });
};

interface AgentRestartStatusDialogProps {
  resolve: { offering: ProviderOfferingDetails; agents: IdentityStatus[] };
}

const AgentRestartStatusDialog: FC<AgentRestartStatusDialogProps> = ({
  resolve: { offering, agents },
}) => (
  <ModalDialog
    title={translate('Configuration the agent runs')}
    subtitle={offering.name}
  >
    <p className="text-quaternary mb-4">
      {translate(
        'The site agent reads its configuration when it starts. A change made in Waldur reaches it after its services are restarted.',
      )}
    </p>
    {agents.map(({ identity, statuses }) => (
      <section key={identity.uuid} className="mb-5 last:mb-0">
        <h3 className="text-sm font-medium mb-2.5">{identity.name}</h3>
        <AgentConfigurationStatusTable statuses={statuses} />
      </section>
    ))}
  </ModalDialog>
);

/**
 * A header action of the agent configuration: shown once an agent of the
 * offering has reported the configuration it runs, and marked when one of
 * its processes needs a restart to load what Waldur serves now.
 */
export const AgentRestartStatusButton: FC<{
  offering: ProviderOfferingDetails;
}> = ({ offering }) => {
  const { openDialog } = useModal();
  const agents = useOfferingAgentStatuses(offering.uuid);
  if (!agents.length) return null;
  const restart = agents.some(({ statuses }) => needsRestart(statuses));
  return (
    <BaseButton
      variant={restart ? 'warning' : 'tertiary'}
      iconNode={<ArrowClockwiseIcon weight="bold" />}
      label={
        restart
          ? translate('Restart needed')
          : translate('Agent runs the current configuration')
      }
      onClick={() =>
        openDialog(AgentRestartStatusDialog, {
          resolve: { offering, agents },
          size: 'lg',
        })
      }
      data-testid="agent-restart-status-button"
    />
  );
};
