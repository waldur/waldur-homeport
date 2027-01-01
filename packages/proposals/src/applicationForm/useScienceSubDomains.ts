import { useQuery } from '@tanstack/react-query';
import { getAllPages } from 'waldur-api-client';
import { scienceSubDomainsList } from 'waldur-js-client';

export interface SubDomainOption {
  uuid: string;
  label: string;
}

const codeAndName = (item: { code?: string; name: string }) =>
  item.code ? `${item.code} ${item.name}` : item.name;

/** Every science sub-domain, named with its domain: one list for every row,
 * rather than a fetch per row. */
export const useScienceSubDomains = (enabled = true) =>
  useQuery({
    queryKey: ['ProposalScienceSubDomains'],
    queryFn: () =>
      getAllPages((page) =>
        scienceSubDomainsList({ query: { page, page_size: 300 } }),
      ).then((data) =>
        data.map<SubDomainOption>((sub) => ({
          uuid: sub.uuid,
          label: `${codeAndName({ code: sub.domain_code, name: sub.domain_name })} › ${codeAndName(sub)}`,
        })),
      ),
    staleTime: 5 * 60 * 1000,
    enabled,
  });
