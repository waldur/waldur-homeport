import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  AgentService,
  marketplaceSiteAgentIdentitiesRetrieve,
} from 'waldur-js-client';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { ExpandableContainer } from '@/table/ExpandableContainer';

import { AgentIdentityExpandableRow } from './AgentIdentityExpandableRow';

// A service belongs to one agent identity: show that identity's details, as
// its row in Agent identities does.
export const AgentServiceExpandableRow: FC<{ row: AgentService }> = ({
  row,
}) => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['SiteAgentIdentity', row.identity],
    queryFn: () =>
      marketplaceSiteAgentIdentitiesRetrieve({
        path: { uuid: row.identity },
      }).then((response) => response.data),
  });

  if (isLoading) {
    return (
      <ExpandableContainer>
        <LoadingSpinner />
      </ExpandableContainer>
    );
  }
  if (isError || !data) {
    return (
      <ExpandableContainer>
        <p className="text-quaternary">
          {translate('Unable to load the agent identity.')}
        </p>
      </ExpandableContainer>
    );
  }
  return <AgentIdentityExpandableRow row={data} />;
};
