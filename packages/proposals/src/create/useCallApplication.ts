import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  EligibilityReason,
  NestedRound,
  ProtectedRound,
  proposalPublicCallsCheckEligibilityRetrieve,
  PublicCall,
} from 'waldur-js-client';

const ELIGIBILITY_STALE_TIME = 60 * 1000;

/**
 * The backend's message when the applicant's only failing check is the
 * organization's limit on proposals held at once. That message is translated
 * and addressed to the applicant, and tells them they only need to wait. The
 * user-restriction messages are neither, so any of those keeps the generic
 * wording (and an older backend without `reasons` does too).
 */
const getCapacityMessage = (reasons?: EligibilityReason[]) =>
  reasons?.length &&
  reasons.every((reason) => reason.code === 'applicant_capacity')
    ? reasons[0].message
    : undefined;

export const getArchivedCallNotice = () =>
  translate('This call is archived and no longer accepts proposals.');

interface CallApplicationOptions {
  call: Pick<
    PublicCall,
    'uuid' | 'state' | 'rounds' | 'has_eligibility_restrictions'
  >;
  /** The round to apply to; any open one of the call without it. */
  preferredRound?: ProtectedRound;
  /** Who applies. Nobody signed in is not asked about. */
  userUuid?: string;
  /** Off where applying leaves for the call's external site. */
  checksEligibility?: boolean;
}

/**
 * Whether the user may start a proposal in a call now, in which round, and
 * why not. The backend checks again when the proposal is created.
 */
export const useCallApplication = ({
  call,
  preferredRound,
  userUuid,
  checksEligibility = true,
}: CallApplicationOptions) => {
  const activeRound = useMemo<NestedRound | ProtectedRound | null>(() => {
    if (call.state !== 'active') return null;
    if (preferredRound) {
      return preferredRound.status === 'open' ? preferredRound : null;
    }
    // Any open round, not merely the first in the list: rounds come back
    // unsorted, so taking rounds[0] hid the Apply action on a call whose open
    // round happened to follow an ended one. A scheduled round is not offered —
    // the backend refuses a proposal until its round opens.
    return call.rounds.find((round) => round.status === 'open') ?? null;
  }, [call, preferredRound]);

  // Asked only where the answer can be "no": the endpoint needs a user, and
  // unrestricted calls skip it, so a list of calls costs no request per call.
  // A strict boolean: react-query reads `enabled: undefined` as enabled.
  const { data: eligibility, isLoading: eligibilityLoading } = useQuery({
    queryKey: ['PublicCallEligibility', call.uuid, userUuid],
    queryFn: () =>
      proposalPublicCallsCheckEligibilityRetrieve({
        path: { uuid: call.uuid },
      }).then((response) => response.data),
    enabled:
      checksEligibility &&
      Boolean(userUuid) &&
      call.has_eligibility_restrictions === true,
    staleTime: ELIGIBILITY_STALE_TIME,
    refetchOnWindowFocus: false,
  });
  // A failed check leaves Apply enabled: proposal creation re-validates the
  // user, so the backend still refuses an ineligible applicant.
  const ineligible = eligibility?.is_eligible === false;
  const capacityMessage = getCapacityMessage(eligibility?.reasons);

  const disabledReason =
    call.state === 'archived'
      ? getArchivedCallNotice()
      : !activeRound
        ? translate('No open round available.')
        : ineligible
          ? capacityMessage ||
            translate('You are not eligible to apply to this call.')
          : eligibilityLoading
            ? translate('Checking eligibility…')
            : undefined;

  return { activeRound, ineligible, capacityMessage, disabledReason };
};
