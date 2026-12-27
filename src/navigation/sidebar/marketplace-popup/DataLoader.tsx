import { keepPreviousData, useQuery } from '@tanstack/react-query';
import classNames from 'classnames';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CategoryGroup } from 'waldur-js-client';

import { SHORT_STALE_TIME } from '@/core/constants';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { getGroupedCategories } from '@/marketplace/category/utils';
import { getCategoryGroups } from '@/marketplace/common/api';
import { Category } from '@/marketplace/types';

import { CategoriesPanel } from './CategoriesPanel';
import {
  PROJECT_TENANTS_UUID,
  RECENTLY_ADDED_OFFERINGS_UUID,
} from './constants';
import { OfferingsPanel } from './OfferingsPanel';
import {
  countProjectTenantOfferings,
  fetchCategories,
  fetchLastNOfferings,
} from './utils';

const MESSAGE_WRAPPER_CLASSES =
  'flex items-center justify-center min-w-1/2 max-lg:w-full h-full';

export const DataLoader = ({
  filter,
  customer,
  project,
  categoryUuid = null,
  showRecentlyAddedOfferings = true,
  onSelectOffering = undefined,
  importableOfferings = false,
}) => {
  const [chosenCategory, selectCategory] = useState<Category | CategoryGroup>();

  const { data: lastOfferings } = useQuery({
    queryKey: [
      'MarketplacePopupNOfferings',
      customer?.uuid,
      project?.uuid,
      categoryUuid,
    ],

    queryFn: () =>
      categoryUuid || !showRecentlyAddedOfferings
        ? null
        : fetchLastNOfferings(customer, project),

    staleTime: SHORT_STALE_TIME,
  });

  const {
    data: categoryGroups,
    isLoading: loadingGroups,
    error: errorGroups,
    refetch: loadCategoryGroups,
  } = useQuery({
    queryKey: ['MarketplaceCategoryGroups'],
    queryFn: () => getCategoryGroups(),
    staleTime: SHORT_STALE_TIME,
  });

  const {
    data: mainCategories,
    isLoading: loadingCategories,
    error: errorCategories,
    refetch: loadCategories,
    isFetching: fetchingCategories,
  } = useQuery({
    queryKey: [
      'MarketplacePopupCategories',
      filter,
      customer?.uuid,
      project?.uuid,
      importableOfferings,
    ],
    queryFn: () =>
      fetchCategories(customer, project, filter, importableOfferings),
    staleTime: SHORT_STALE_TIME,
    placeholderData: keepPreviousData,
  });

  const listsTenants =
    Boolean(project) && !categoryUuid && !importableOfferings;
  const { data: tenantOfferingCount } = useQuery({
    queryKey: [
      'MarketplacePopupTenantCount',
      customer?.uuid,
      project?.uuid,
      filter,
    ],
    queryFn: () => countProjectTenantOfferings(customer, project, filter),
    staleTime: SHORT_STALE_TIME,
    enabled: listsTenants,
    // Keep the entry while a search or another project is counted.
    placeholderData: keepPreviousData,
  });
  const tenantsCategory = useMemo(
    () =>
      listsTenants && tenantOfferingCount
        ? ({
            uuid: PROJECT_TENANTS_UUID,
            title: translate('Existing private clouds'),
            offering_count: tenantOfferingCount,
          } as Category)
        : null,
    [listsTenants, tenantOfferingCount],
  );

  const categories = useMemo(() => {
    if (!Array.isArray(mainCategories)) return [];
    const nonZeroCategories = mainCategories.filter(
      (category) => category.offering_count > 0 || category.needs_private_cloud,
    );

    if (lastOfferings && lastOfferings.length > 0) {
      const recentlyAddedOfferingsCategory: Category | CategoryGroup = {
        icon: undefined,
        offering_count: lastOfferings.length,
        title: translate('Recently added offerings'),
        uuid: RECENTLY_ADDED_OFFERINGS_UUID,
        url: undefined,
      };
      nonZeroCategories.unshift(recentlyAddedOfferingsCategory as Category);
    }
    if (tenantsCategory) {
      nonZeroCategories.unshift(tenantsCategory);
    }
    // Group categories
    const groupedCategories = getGroupedCategories(
      nonZeroCategories,
      categoryGroups,
    );
    if (categoryUuid) {
      const cat = groupedCategories.find((g) => {
        if (g.categories?.length) {
          // find in sub-categories
          return g.categories.some((c) => c.uuid === categoryUuid);
        }
        return g.uuid === categoryUuid;
      });

      return cat ? [cat] : [];
    }
    return groupedCategories;
  }, [mainCategories, categoryGroups, lastOfferings, tenantsCategory]);

  // The pinned entry goes away with its project, or when nothing matches.
  const selectedCategory =
    chosenCategory?.uuid === PROJECT_TENANTS_UUID && !tenantsCategory
      ? null
      : chosenCategory;

  // Open the tenants once per project, unless the user is already elsewhere.
  const openedForProject = useRef<string>(null);
  useEffect(() => {
    if (!tenantsCategory || openedForProject.current === project.uuid) return;
    openedForProject.current = project.uuid;
    if (!selectedCategory) {
      selectCategory(tenantsCategory);
    }
  }, [tenantsCategory, project?.uuid, selectedCategory]);

  const selectCategoryAndLoadData = (category: Category) => {
    if (!category) return;
    selectCategory(category);
  };

  useEffect(() => {
    // Open category if there is only one item
    if (categoryUuid && categories.length === 1) {
      selectCategory(categories[0]);
    }
  }, [categoryUuid, categories, selectCategory]);

  return (
    <div className="flex flex-col lg:flex-row h-80 max-h-[calc(100dvh-17rem)] min-h-56">
      {loadingCategories || loadingGroups ? (
        <div className={classNames(MESSAGE_WRAPPER_CLASSES, 'p-3')}>
          <LoadingSpinner />
        </div>
      ) : errorCategories || errorGroups ? (
        <div className={MESSAGE_WRAPPER_CLASSES}>
          <LoadingErred
            message={translate('Unable to load categories')}
            loadData={() => loadCategoryGroups() && loadCategories()}
            className="text-danger my-8 mx-3"
          />
        </div>
      ) : (
        <CategoriesPanel
          categories={categories}
          selectedCategory={selectedCategory}
          selectCategory={selectCategoryAndLoadData}
          filter={filter}
          loading={fetchingCategories}
        />
      )}

      {selectedCategory && (
        <OfferingsPanel
          lastOfferings={lastOfferings}
          customer={customer}
          project={project}
          category={selectedCategory}
          filter={filter}
          goBack={() => selectCategory(null)}
          selectable={Boolean(onSelectOffering)}
          onSelect={onSelectOffering}
          importable={importableOfferings}
        />
      )}
    </div>
  );
};
