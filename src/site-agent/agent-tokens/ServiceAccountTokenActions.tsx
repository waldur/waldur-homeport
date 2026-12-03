import {
  serviceAccountTokensDestroy,
  serviceAccountTokensRotate,
} from 'waldur-js-client';

import {
  buildSiteAgentTokenConfig,
  getAbsoluteApiUrl,
  getBoundOfferings,
} from '@/site-agent/siteAgentTokenConfig';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { PersonalAccessTokenRevokeButton } from '@/user/personal-access-tokens/PersonalAccessTokenRevokeButton';
import { PersonalAccessTokenRotateButton } from '@/user/personal-access-tokens/PersonalAccessTokenRotateButton';

const rotate = (uuid: string) =>
  serviceAccountTokensRotate({ path: { uuid } }) as Promise<{ data: any }>;

const revoke = (uuid: string) =>
  serviceAccountTokensDestroy({ path: { uuid } });

/** The site agent configuration for the new secret, when the token serves
 * offerings. */
export const getAgentConfig = (rotated: {
  token: string;
  allowed_scopes?: { type: string; uuid?: string | null; name?: string }[];
}) => {
  const offerings = getBoundOfferings(rotated.allowed_scopes ?? []);
  return offerings.length
    ? buildSiteAgentTokenConfig({
        token: rotated.token,
        apiUrl: getAbsoluteApiUrl(),
        offerings,
      })
    : undefined;
};

export const RotateAction = (props) => (
  <PersonalAccessTokenRotateButton
    {...props}
    rotate={rotate}
    getAgentConfig={getAgentConfig}
  />
);

export const RevokeAction = (props) => (
  <PersonalAccessTokenRevokeButton {...props} revoke={revoke} />
);

export const ServiceAccountTokenActions = ({ row, fetch }) =>
  row.is_active ? (
    <ActionsDropdown
      row={row}
      refetch={fetch}
      actions={[RotateAction, RevokeAction]}
    />
  ) : null;
