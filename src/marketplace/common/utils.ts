import { useQuery } from '@tanstack/react-query';
import { organizationGroupsList } from 'waldur-js-client';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { STALE_TIME } from '@/core/constants';
import { translate } from '@/i18n';
import { useUser } from '@/workspace/hooks';

export {
  formatIntField,
  getBillingPeriods,
  getLimitParser,
  getLimitPeriodMultiplier,
  getLimitStep,
  maxAmount,
  minAmount,
  parseFloatOrNull,
  parseIntField,
  validateNonNegative,
} from 'waldur-marketplace';

export const useOrganizationGroups = () => {
  const user = useUser();

  const query = useQuery({
    queryKey: ['organizationGroups'],

    queryFn: () =>
      getAllPages((page) =>
        organizationGroupsList({ query: { page, page_size: MAX_PAGE_SIZE } }),
      ).then((items) =>
        items.map((item) => ({
          ...item,
          value: item.url,
        })),
      ),

    staleTime: STALE_TIME,
  });

  const disabled = query.data?.length === 0 && !user.is_staff;
  const tooltip = disabled
    ? translate(
        'Access policies cannot be configured because no organization groups are defined.',
      )
    : undefined;

  return { ...query, disabled, tooltip };
};
