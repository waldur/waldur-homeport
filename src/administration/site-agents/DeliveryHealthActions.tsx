import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { useSelector } from 'react-redux';
import {
  AgentHealth,
  DeliveryAffectedResource,
  marketplaceProviderOfferingsSyncResources,
  marketplaceResourcesPull,
  marketplaceSiteAgentIdentitiesDestroy,
  OfferingDeliveryHealth,
} from 'waldur-js-client';

import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { isStaff } from '@/workspace/selectors';

// The actions below run from a row's dropdown, not inside a modal, so a
// success must not close a surrounding dialog.

/** Sends the resource to its site agent again, as the resource page's Pull does. */
const ResourceResyncAction: FC<{
  row: DeliveryAffectedResource;
  reachesAgent: boolean;
}> = ({ row, reachesAgent }) => {
  const { mutate, isPending } = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      marketplaceResourcesPull({ path: { uuid: row.resource_uuid } }),
    successMessage: translate(
      'The site agent has been asked to resync {name}.',
      { name: row.resource_name },
    ),
    errorMessage: translate('Unable to ask the site agent to resync.'),
    closeModal: false,
  });
  return (
    <ActionItem
      title={translate('Ask the agent to resync')}
      action={() => mutate()}
      iconNode={<ArrowsClockwiseIcon weight="bold" />}
      disabled={isPending || !reachesAgent}
      tooltip={
        reachesAgent
          ? undefined
          : translate(
              'No site agent of this offering takes messages. It picks the resource up on its next scheduled run.',
            )
      }
    />
  );
};

export const DeliveryResourceActions: FC<{
  row: DeliveryAffectedResource;
  // Whether an agent of the resource's offering hears a resync.
  reachesAgent: boolean;
}> = ({ row, reachesAgent }) => (
  <ActionsDropdown row={row}>
    <ResourceResyncAction row={row} reachesAgent={reachesAgent} />
  </ActionsDropdown>
);

const OfferingSyncAction: FC<{ row: OfferingDeliveryHealth }> = ({ row }) => {
  const { mutate, isPending } = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      marketplaceProviderOfferingsSyncResources({
        path: { uuid: row.offering_uuid },
      }),
    successMessage: translate('Resource synchronization has been requested.'),
    errorMessage: translate('Unable to request resource synchronization.'),
    closeModal: false,
    confirmation: {
      title: translate('Synchronize resources'),
      body: translate(
        'The site agent will reconcile all resources of offering {name} with the backend: missing accounts will be recreated and user memberships and limits will be re-applied. Are you sure?',
        { name: row.offering_name },
      ),
      options: {
        type: 'warning',
        positiveButton: translate('Synchronize'),
        negativeButton: translate('Cancel'),
      },
    },
  });
  // The server refuses the request too; saying why here saves the attempt.
  const reason = !row.agents.length
    ? translate('No site agent is registered for this offering.')
    : !row.takes_sync_requests
      ? translate(
          'No site agent of this offering takes synchronization requests: they need event processing and version 1.0.5 or later.',
        )
      : undefined;
  return (
    <ActionItem
      title={translate('Synchronize resources')}
      action={() => mutate()}
      iconNode={<ArrowsClockwiseIcon weight="bold" />}
      disabled={isPending || Boolean(reason)}
      tooltip={reason}
    />
  );
};

/**
 * Removes the record of an agent that no longer runs, so it stops marking
 * the offering. Staff clean these up explicitly: a record is never expired.
 */
const RemoveAgentAction: FC<{ agent: AgentHealth; refetch: () => void }> = ({
  agent,
  refetch,
}) => {
  const { mutate, isPending } = useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      marketplaceSiteAgentIdentitiesDestroy({ path: { uuid: agent.uuid } }),
    refetch,
    invalidateQueries: [{ queryKey: ['agent-identities'] }],
    successMessage: translate('Agent {name} removed.', { name: agent.name }),
    errorMessage: translate('Unable to remove the agent.'),
    closeModal: false,
    confirmation: {
      title: translate('Remove agent {name}', { name: agent.name }),
      body: translate(
        'Remove the record of agent "{name}"? Do this only for an agent that no longer runs. Its services, processors and event queue are removed with it; an agent that is still running registers again only when it restarts, and receives no events until then.',
        { name: agent.name },
      ),
      options: { forDeletion: true },
    },
  });
  return (
    <RemovalActionItem
      title={translate('Remove agent {name}', { name: agent.name })}
      action={() => mutate()}
      disabled={isPending}
      staff
    />
  );
};

export const DeliveryOfferingActions: FC<{
  row: OfferingDeliveryHealth;
  refetch: () => void;
}> = ({ row, refetch }) => {
  const staff = useSelector(isStaff);
  // Only an agent the view marks is a candidate for removal.
  const removable = staff
    ? row.agents.filter((agent) => agent.problems.length)
    : [];
  return (
    <ActionsDropdown row={row} refetch={refetch}>
      <OfferingSyncAction row={row} />
      {removable.map((agent) => (
        <RemoveAgentAction key={agent.uuid} agent={agent} refetch={refetch} />
      ))}
    </ActionsDropdown>
  );
};
