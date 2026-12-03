import { LinkBreakIcon, PlusIcon } from '@phosphor-icons/react';
import {
  serviceAccountTokensDestroy,
  serviceAccountTokensRemoveTarget,
  serviceAccountTokensRotate,
} from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import {
  buildSiteAgentTokenConfig,
  getAbsoluteApiUrl,
  getBoundOfferings,
} from '@/site-agent/siteAgentTokenConfig';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { PersonalAccessTokenRevokeButton } from '@/user/personal-access-tokens/PersonalAccessTokenRevokeButton';
import { PersonalAccessTokenRotateButton } from '@/user/personal-access-tokens/PersonalAccessTokenRotateButton';
import { SITE_AGENT_TEMPLATE } from '@/user/personal-access-tokens/wizard/tokenPayload';

const AddAgentTokenTargetDialog = lazyComponent(() =>
  import('./AddAgentTokenTargetDialog').then((module) => ({
    default: module.AddAgentTokenTargetDialog,
  })),
);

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

const AddTargetAction = ({ row, refetch }) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('Add to another offering')}
      action={() =>
        openDialog(AddAgentTokenTargetDialog, { resolve: { row, refetch } })
      }
      iconNode={<PlusIcon weight="bold" />}
    />
  );
};

interface Offering {
  uuid: string;
  name: string;
}

const countOfferings = (row) =>
  (row.allowed_scopes ?? []).filter((binding) => binding.type === 'offering')
    .length;

/** Takes one offering from the token, and the role there from its user. The
 * last one stays: a token with no binding would be unrestricted. */
export const RemoveTargetAction = ({
  row,
  refetch,
  offering,
}: {
  row;
  refetch?: () => void;
  offering: Offering;
}) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      serviceAccountTokensRemoveTarget({
        path: { uuid: row.uuid },
        body: {
          template: SITE_AGENT_TEMPLATE,
          target_type: 'offering',
          target_uuid: offering.uuid,
        },
      }),
    refetch,
    confirmation: {
      title: translate('Remove from this offering'),
      body: translate(
        "The token stops working for {offering}, and {username} stops being its manager unless another of its tokens still serves it. Remove the offering from the site agent's configuration too.",
        { offering: offering.name, username: row.username },
      ),
    },
    successMessage: translate('The token no longer serves this offering.'),
    errorMessage: translate('Unable to remove the offering.'),
  });
  const isLast = countOfferings(row) <= 1;
  return (
    <ActionItem
      title={translate('Remove from this offering')}
      action={mutate}
      iconNode={<LinkBreakIcon weight="bold" />}
      disabled={isPending || isLast}
      tooltip={
        isLast
          ? translate(
              'This is the only offering of the token. Revoke the token instead.',
            )
          : undefined
      }
    />
  );
};

/** Row actions; on an offering's page, also removing it from the token. */
export const getServiceAccountTokenActions = (offering?: Offering) => {
  const actions = offering
    ? [
        RotateAction,
        AddTargetAction,
        (props) => <RemoveTargetAction {...props} offering={offering} />,
        RevokeAction,
      ]
    : [RotateAction, AddTargetAction, RevokeAction];
  const ServiceAccountTokenActions = ({ row, fetch }) =>
    row.is_active ? (
      <ActionsDropdown row={row} refetch={fetch} actions={actions} />
    ) : null;
  return ServiceAccountTokenActions;
};
