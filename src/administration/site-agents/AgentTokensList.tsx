import { useMemo } from 'react';

import { ServiceAccountTokensTable } from '@/site-agent/agent-tokens/ServiceAccountTokensTable';

/** Every service account's token, such as those of dedicated agent users. */
export const AgentTokensList = () => {
  const filter = useMemo(() => ({}), []);
  return (
    <ServiceAccountTokensTable table="admin-agent-tokens" filter={filter} />
  );
};
