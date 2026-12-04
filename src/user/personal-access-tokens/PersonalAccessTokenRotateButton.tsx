import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { personalAccessTokensRotate } from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';

const PersonalAccessTokenSecretDialog = lazyComponent(() =>
  import('./PersonalAccessTokenSecretDialog').then((module) => ({
    default: module.PersonalAccessTokenSecretDialog,
  })),
);

interface RotatedToken {
  token: string;
  name: string;
  username?: string;
  allowed_scopes?: { type: string; uuid?: string | null; name?: string }[];
}

interface PersonalAccessTokenRotateButtonProps {
  row: { uuid: string; is_active: boolean };
  refetch?: () => void;
  /** The rotate call; the caller's own token by default. */
  rotate?: (uuid: string) => Promise<{ data: RotatedToken }>;
  /** A configuration to show with the new secret, such as a site agent's. */
  getAgentConfig?: (rotated: RotatedToken) => string | undefined;
}

const rotateOwnToken = (uuid: string) =>
  personalAccessTokensRotate({ path: { uuid } }) as Promise<{
    data: RotatedToken;
  }>;

export const PersonalAccessTokenRotateButton = ({
  row,
  refetch,
  rotate = rotateOwnToken,
  getAgentConfig,
}: PersonalAccessTokenRotateButtonProps) => {
  const { openDialog } = useModal();

  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () => rotate(row.uuid),
    successMessage: translate('Token has been rotated.'),
    errorMessage: translate('Unable to rotate token.'),
    refetch,
    onSuccess: (response) => {
      openDialog(PersonalAccessTokenSecretDialog, {
        size: 'lg',
        resolve: {
          token: response.data.token,
          tokenName: response.data.name,
          username: response.data.username,
          agentConfig: getAgentConfig?.(response.data),
          rotated: true,
        },
      });
    },
    confirmation: {
      title: translate('Rotate token'),
      body: translate(
        'Are you sure you want to rotate this token? The current token will stop working immediately and a new token will be generated.',
      ),
    },
  });

  return (
    <ActionItem
      title={translate('Rotate')}
      action={mutate}
      iconNode={<ArrowsClockwiseIcon weight="bold" />}
      disabled={isPending || !row.is_active}
      tooltip={
        !row.is_active ? translate('Cannot rotate a revoked token.') : undefined
      }
    />
  );
};
