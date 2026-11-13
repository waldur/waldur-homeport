import { useQuery } from '@tanstack/react-query';
import {
  CategoryColumn,
  CategoryColumnRequest,
  marketplaceCategoryColumnsCreate,
  marketplaceCategoryColumnsList,
  marketplaceCategoryColumnsUpdate,
} from 'waldur-js-client';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { translate } from '@/i18n';
import { Category, CategoryGroup } from '@/marketplace/types';
import { useManagedMutation } from '@/modal/useManagedMutation';

export const countSelectedFilters = (filterValues) => {
  const selectedFilters = [];
  if (filterValues) {
    Object.keys(filterValues).forEach((value) => {
      const fieldKey = value.split('-')[1];
      if (selectedFilters.indexOf(fieldKey) === -1) {
        selectedFilters.push(fieldKey);
      }
    });
  }
  return selectedFilters.length;
};

export const countSelectedFilterValues = (filterValues, key) => {
  let counter = 0;
  if (filterValues) {
    Object.keys(filterValues).forEach((value) => {
      const filterName = value.split('-')[1];
      if (filterName === key) {
        counter += 1;
      }
    });
  }
  return counter;
};

interface CategoryItem {
  title: string;
  to?: string;
  params?: {
    category_uuid?: string;
    group_uuid?: string;
    category?: string;
    initialMode?: string;
  };
  heading?: boolean;
}

const byTitle = (a: { title: string }, b: { title: string }) =>
  a.title.localeCompare(b.title);

/**
 * The Offerings menu: each category group is a caption over its categories,
 * which open the group page on their own tab; categories outside any group
 * link to their own page.
 */
export const getCategoryItems = (
  categories: Pick<Category, 'uuid' | 'group' | 'title'>[],
  categoryGroups: Pick<CategoryGroup, 'uuid' | 'title' | 'url'>[] = [],
) => {
  if (!categories.length) return [];
  const children: CategoryItem[] = [
    {
      title: translate('All offerings'),
      to: 'public.offerings',
      params: { initialMode: 'table' },
    },
    ...categories
      .filter(
        (category) =>
          !categoryGroups.some((group) => group.url === category.group),
      )
      .sort(byTitle)
      .map((category) => ({
        title: category.title,
        to: 'public.marketplace-category',
        params: { category_uuid: category.uuid },
      })),
  ];

  [...categoryGroups].sort(byTitle).forEach((group) => {
    const members = categories
      .filter((category) => category.group === group.url)
      .sort(byTitle);
    if (!members.length) return;
    children.push(
      { title: group.title, heading: true },
      ...members.map((category) => ({
        title: category.title,
        to: 'public.marketplace-category-group',
        params: { group_uuid: group.uuid, category: category.uuid },
      })),
    );
  });

  return [
    {
      title: translate('Offerings'),
      children,
    },
  ];
};

export const getGroupedCategories = (
  categories: Pick<
    Category,
    | 'uuid'
    | 'offering_count'
    | 'group'
    | 'icon'
    | 'title'
    | 'description'
    | 'resource_count'
  >[],
  categoryGroups: CategoryGroup[],
): CategoryGroup[] => {
  return categories.reduce((acc, category) => {
    const categoryGroup = categoryGroups?.find(
      (group) => category.group === group.url,
    );
    if (categoryGroup) {
      const existGroup = acc.find((item) => item.uuid === categoryGroup.uuid);
      if (existGroup) {
        existGroup.categories.push(category);
        existGroup.offering_count += category.offering_count;
        existGroup.resource_count =
          (existGroup.resource_count || 0) + (category.resource_count || 0);
      } else {
        acc.push({
          ...categoryGroup,
          categories: [category],
          offering_count: category.offering_count,
          resource_count: category.resource_count,
        });
      }
    } else {
      acc.push(category);
    }
    return acc;
  }, []);
};

interface FormData {
  columns: CategoryColumn[];
}

export const useCategoryColumnsEditor = (category: Category) => {
  const asyncState = useQuery({
    queryKey: ['utils', category.uuid],

    queryFn: () =>
      getAllPages((page) =>
        marketplaceCategoryColumnsList({
          query: {
            page,
            page_size: MAX_PAGE_SIZE,
            category_uuid: category.uuid,
          },
        }),
      ),
  });

  const submitMutation = useManagedMutation<any, any, FormData>({
    mutationFn: async (formData) => {
      const columnRequests = formData.columns.map((column: CategoryColumn) => {
        if (column.uuid) {
          return marketplaceCategoryColumnsUpdate({
            path: { uuid: column.uuid },
            body: column as CategoryColumnRequest,
          });
        } else {
          return marketplaceCategoryColumnsCreate({
            body: { ...column, category: category.url },
          });
        }
      });

      await Promise.all(columnRequests);
    },
    successMessage: translate('Category columns have been successfully saved.'),
    errorMessage: translate(
      'Unable to save category columns. Please try again.',
    ),
  });

  const submitRequest = (values: FormData) =>
    submitMutation.mutateAsync(values);

  const initialValues = { columns: asyncState.data || [] };

  return {
    asyncState,
    submitRequest,
    category: category,
    initialValues,
  };
};
