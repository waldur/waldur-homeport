import { useGrants } from 'waldur-shell';

import { setRoleNameSource } from './roleNames';

/** For an app: names the roles in messages as the deployment does. */
export const useRoleNames = () => {
  const names = useGrants().data?.roleNames;
  // While rendering, not in an effect: what the app renders next reads it.
  setRoleNameSource((role) => names?.get(role));
};
