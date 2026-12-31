import { useRouter } from '@uirouter/react';
import { useCallback } from 'react';
import { NestedRound, ProtectedRound } from 'waldur-js-client';

import { useCallApplication } from 'waldur-proposals';

import { lazyComponent } from '@/core/lazyComponent';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useNotify } from '@/store/notify';
import { useUser } from '@/workspace/hooks';

import { Call } from '../types';

const ProposalCreateDialog = lazyComponent(() =>
  import('@/proposals/proposal/create/AddProposalDialog').then((module) => ({
    default: module.AddProposalDialog,
  })),
);

export const usePublicCallApply = (
  call: Call,
  preferredRound?: ProtectedRound,
) => {
  const user = useUser();
  const router = useRouter();

  const { openDialog } = useModal();
  const { showInfo } = useNotify();

  const callOnly = isFeatureVisible(MarketplaceFeatures.call_only);
  const hidden = callOnly && !call.external_url;

  // In call-only mode Apply leaves for the call's external site.
  const { activeRound, ineligible, capacityMessage, disabledReason } =
    useCallApplication({
      call,
      preferredRound,
      userUuid: user?.uuid,
      checksEligibility: !callOnly,
    });

  const handleApply = useCallback(
    (e?: React.MouseEvent) => {
      if (!user) {
        router.stateService.go('login', {
          toState: 'calls-for-proposals',
          toParams: { call_uuid: call.uuid },
        });
        showInfo(translate('Please log in to submit a proposal.'));
        e?.preventDefault();
        return;
      }
      if (ineligible) {
        e?.preventDefault();
        return;
      }
      if (
        isFeatureVisible(MarketplaceFeatures.call_only) &&
        call.external_url
      ) {
        document.location.href = call.external_url;
      } else if (activeRound) {
        openDialog(ProposalCreateDialog, {
          resolve: {
            call,
            round: activeRound as unknown as NestedRound,
          },
        });
      }
      e?.preventDefault();
    },
    [activeRound, ineligible, user, router, call],
  );

  return {
    activeRound,
    hidden,
    handleApply,
    ineligible,
    disabledReason,
    capacityMessage,
  };
};
