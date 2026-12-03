import { FunctionComponent } from 'react';
import { PersonalAccessToken } from 'waldur-js-client';

import { Badge } from 'waldur-ui';

import { translate } from '@/i18n';

export const PersonalAccessTokenStatus: FunctionComponent<{
  row: Pick<PersonalAccessToken, 'is_active' | 'expires_at'>;
}> = ({ row }) => {
  if (!row.is_active) {
    return (
      <Badge variant="danger" tone="outline">
        {translate('Revoked')}
      </Badge>
    );
  }
  if (new Date(row.expires_at) < new Date()) {
    return (
      <Badge variant="warning" tone="outline">
        {translate('Expired')}
      </Badge>
    );
  }
  return (
    <Badge variant="success" tone="outline">
      {translate('Active')}
    </Badge>
  );
};
