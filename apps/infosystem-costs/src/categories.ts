import { useQuery } from '@tanstack/react-query';
import { CategoryComponent, marketplaceCategoriesList } from 'waldur-js-client';

/** A marketplace category with the components capacity is sized in. */
export interface SizedCategory {
  uuid: string;
  title: string;
  default_vm_category?: boolean;
  components: CategoryComponent[];
}

/**
 * The categories capacity can be sized in: those with components. The
 * forecast sizes raw capacity in one, the calculator a function in each.
 */
export const useSizedCategories = () =>
  useQuery({
    queryKey: ['SizedCategories'],
    queryFn: () =>
      marketplaceCategoriesList({
        query: {
          field: ['uuid', 'title', 'components', 'default_vm_category'],
          page_size: 100,
        },
      }).then((response) =>
        (response.data as SizedCategory[]).filter(
          (category) => category.components?.length,
        ),
      ),
    staleTime: 5 * 60 * 1000,
  });
