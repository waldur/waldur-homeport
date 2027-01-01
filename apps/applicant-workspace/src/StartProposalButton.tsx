import { useQueryClient } from '@tanstack/react-query';
import { translate } from 'waldur-i18n-runtime';
import { PublicCall } from 'waldur-js-client';
import { isFeatureOn } from 'waldur-projects';
import { CreateProposalDialog, useCallApplication } from 'waldur-proposals';
import { GRANTS_QUERY_KEY, useCurrentUser } from 'waldur-shell';
import { BaseButton, useModal } from 'waldur-ui';

import { useDeploymentConfig } from './queries';
import { navigate, proposalHref } from './router';

/** Where applying happens on the call's external site, not in Waldur. */
const CALL_ONLY = 'marketplace.call_only';

/**
 * Starts a proposal in the call's open round and opens it, or says why the
 * user cannot.
 */
export const StartProposalButton = ({ call }: { call: PublicCall }) => {
  const userUuid = useCurrentUser()?.uuid;
  const { data: config, isError } = useDeploymentConfig();
  const { openDialog } = useModal();
  const queryClient = useQueryClient();
  const callOnly = Boolean(config) && isFeatureOn(config, CALL_ONLY);
  const { activeRound, disabledReason } = useCallApplication({
    call,
    userUuid,
    checksEligibility: Boolean(config) && !callOnly,
  });

  if (callOnly && !call.external_url) return null;

  const start = () => {
    if (callOnly) {
      window.location.assign(call.external_url);
      return;
    }
    openDialog(CreateProposalDialog, {
      resolve: {
        call,
        round: activeRound,
        config,
        onCreated: (proposalUuid: string) => {
          // The author's role on it is new.
          queryClient.invalidateQueries({ queryKey: GRANTS_QUERY_KEY });
          navigate(proposalHref(proposalUuid));
        },
      },
    });
  };

  return (
    <BaseButton
      variant="text-primary"
      size="sm"
      label={translate('Apply to call')}
      onClick={start}
      disabled={!config || Boolean(disabledReason)}
      disabledReason={
        disabledReason ??
        (isError
          ? translate('Could not load the settings. Reload the page.')
          : translate('Loading…'))
      }
    />
  );
};
