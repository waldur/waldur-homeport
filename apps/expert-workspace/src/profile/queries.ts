import { useQuery } from '@tanstack/react-query';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import {
  CoiDisclosureForm,
  coiDisclosuresList,
  ExpertAvailability,
  proposalExpertAvailabilityAnswer,
  proposalExpertAvailabilityList,
} from 'waldur-js-client';
import { useCurrentUser, useManagedMutation } from 'waldur-shell';

import { EXPERT_WORKSPACE_QUERY_KEY } from '../queries';

import { availabilityAnswerBody, AvailabilityStatus } from './availability';

/**
 * The coming rounds of the calls the user sits on a panel of, the soonest
 * cut-off first, each with their answer and the call managers' decision.
 */
const fetchMyAvailability = (): Promise<ExpertAvailability[]> =>
  getAllPages((page) =>
    proposalExpertAvailabilityList({
      query: { page, page_size: MAX_PAGE_SIZE },
    }),
  );

/**
 * The disclosures filed under the user's reviewer profile. The endpoint
 * also lists those of calls the user manages, so it is asked for this
 * profile's alone.
 */
const fetchMyDisclosures = (
  profileUuid: string,
): Promise<CoiDisclosureForm[]> =>
  getAllPages((page) =>
    coiDisclosuresList({
      query: {
        reviewer_uuid: profileUuid,
        o: ['-created'],
        page,
        page_size: MAX_PAGE_SIZE,
      },
    }),
  );

export const useMyAvailability = () => {
  const userUuid = useCurrentUser()?.uuid;
  return useQuery({
    queryKey: [EXPERT_WORKSPACE_QUERY_KEY, 'availability', userUuid],
    queryFn: fetchMyAvailability,
    enabled: Boolean(userUuid),
  });
};

export const useMyDisclosures = (profileUuid: string | undefined) =>
  useQuery({
    queryKey: [EXPERT_WORKSPACE_QUERY_KEY, 'disclosures', profileUuid],
    queryFn: () => fetchMyDisclosures(profileUuid),
    enabled: Boolean(profileUuid),
  });

/** The expert's answer for one round (cut-off), with a note for the call's
 * managers. */
export interface AvailabilityAnswer {
  roundUuid: string;
  available: AvailabilityStatus;
  note?: string;
}

/**
 * Saves the expert's answer for a round, from the Profile page's dialog or
 * the Tasks page's card alike, and reads the app's queries again: the round
 * no longer asks for an answer. `closeModal` closes the dialog it is sent
 * from; the card has none to close.
 */
export const useAnswerAvailability = ({
  closeModal = true,
}: { closeModal?: boolean } = {}) =>
  useManagedMutation<unknown, unknown, AvailabilityAnswer>({
    mutationFn: ({ roundUuid, ...values }) =>
      proposalExpertAvailabilityAnswer({
        body: availabilityAnswerBody(roundUuid, values),
      }),
    successMessage: translate('Your availability has been saved.'),
    errorMessage: translate('Unable to save your availability.'),
    invalidateQueries: [{ queryKey: [EXPERT_WORKSPACE_QUERY_KEY] }],
    closeModal,
  });
