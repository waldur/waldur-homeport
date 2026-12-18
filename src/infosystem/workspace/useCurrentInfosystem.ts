import { useCurrentStateAndParams } from '@uirouter/react';

import { useInfosystem } from '../hooks';

/**
 * The infosystem of the workspace the user is in. The workspace's resolve has
 * already put it in the query cache, so this does not wait on a request.
 */
export const useCurrentInfosystem = () => {
  const {
    params: { infosystem_uuid },
  } = useCurrentStateAndParams();
  return useInfosystem(infosystem_uuid);
};
