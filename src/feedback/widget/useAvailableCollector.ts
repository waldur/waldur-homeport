import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { feedbackCollectorsAvailableRetrieve } from 'waldur-js-client';

import { useUser } from '@/workspace/hooks';
import { getCustomer, getProject } from '@/workspace/selectors';

/**
 * The collector the user may send feedback to, asked once per workspace.
 * No collector, no entry point anywhere.
 */
export const useAvailableCollector = () => {
  const user = useUser();
  const customer = useSelector(getCustomer);
  const project = useSelector(getProject);
  const { data } = useQuery({
    queryKey: ['FeedbackCollectorAvailable', user?.uuid, customer?.uuid],
    // 204 when no collector's audience includes the user.
    queryFn: () =>
      feedbackCollectorsAvailableRetrieve().then(({ data }) =>
        data && 'uuid' in data ? data : null,
      ),
    enabled: Boolean(user),
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  return {
    collector: data ?? null,
    customerUuid: customer?.uuid,
    projectUuid: project?.uuid,
  };
};
