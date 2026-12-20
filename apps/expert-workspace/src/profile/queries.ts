import { useQuery } from '@tanstack/react-query';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  CoiDisclosureForm,
  coiDisclosuresList,
  ExpertAvailability,
  proposalExpertAvailabilityList,
} from 'waldur-js-client';
import { useCurrentUser } from 'waldur-shell';

import { EXPERT_WORKSPACE_QUERY_KEY } from '../queries';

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
