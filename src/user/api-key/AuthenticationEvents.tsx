import { FunctionComponent, useMemo } from 'react';

import { BaseEventsList } from '@/events/BaseEventsList';
import { translate } from '@/i18n';

export const AuthenticationEvents: FunctionComponent<{ user }> = ({ user }) => {
  const filter = useMemo(
    () => ({
      scope: user.url,
      feature: 'auth',
    }),
    [user.url],
  );
  return (
    <BaseEventsList
      table={`authentication-events-${user.uuid}`}
      title={translate('Authentication events')}
      verboseName={translate('Authentication events')}
      filter={filter}
    />
  );
};
