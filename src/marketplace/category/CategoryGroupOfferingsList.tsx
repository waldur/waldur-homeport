import { useCurrentStateAndParams } from '@uirouter/react';
import { FunctionComponent, useMemo } from 'react';
import { useSelector } from 'react-redux';

import { translate } from '@/i18n';
import { TableTab } from '@/table/types';

import {
  getContextFiltersForOfferings,
  getMarketplaceFilters,
} from '../landing/filter/store/selectors';

import { PublicOfferingsList } from './PublicOfferingsList';

export const CategoryGroupOfferingsList: FunctionComponent<{
  categoryGroup;
}> = ({ categoryGroup }) => {
  const filters = useSelector(getMarketplaceFilters);
  const {
    params: { category },
  } = useCurrentStateAndParams();
  const filter = useMemo(
    () => ({
      ...getContextFiltersForOfferings(filters),
      category_group_uuid: categoryGroup.uuid,
      ...(category ? { category_uuid: category } : {}),
    }),
    [categoryGroup, filters, category],
  );
  const tabs = useMemo<TableTab[]>(
    () => [
      {
        key: 'all',
        title: translate('All'),
        params: { category: null },
        default: true,
      },
      ...(categoryGroup.categories ?? []).map((item) => ({
        key: item.uuid,
        title: item.title,
        params: { category: item.uuid },
      })),
    ],
    [categoryGroup],
  );

  return (
    <PublicOfferingsList
      showOrganization={false}
      filter={filter}
      title={categoryGroup.title}
      subtitle={categoryGroup.description}
      tabs={tabs}
    />
  );
};
