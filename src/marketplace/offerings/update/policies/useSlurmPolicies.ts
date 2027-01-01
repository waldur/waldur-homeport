import { useQuery } from '@tanstack/react-query';
import { marketplaceSlurmPeriodicUsagePoliciesList } from 'waldur-js-client';

/** The offering's SLURM periodic usage policies. The backend allows one. */
export const useSlurmPolicies = (
  offeringUuid: string | undefined,
  enabled = true,
) =>
  useQuery({
    queryKey: ['slurm-policies', offeringUuid],
    queryFn: async () => {
      const response = await marketplaceSlurmPeriodicUsagePoliciesList({
        query: { scope_uuid: offeringUuid },
      });
      return response.data;
    },
    enabled: enabled && !!offeringUuid,
  });
