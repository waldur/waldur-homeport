import { KeyboardEvent } from 'react';
import {
  marketplaceCategoriesList,
  marketplaceProviderOfferingsList,
  marketplacePublicOfferingsList,
  OfferingState,
  Project,
} from 'waldur-js-client';

import { fetchResultCount, getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { Category } from '@/marketplace/types';
import { Customer } from '@/workspace/types';

export const fetchCategories = (
  customer: Customer,
  project: Project,
  offering_name = '',
) =>
  getAllPages((page) =>
    marketplaceCategoriesList({
      query: {
        page,
        page_size: MAX_PAGE_SIZE,
        ...(customer ? { allowed_customer_uuid: customer.uuid } : {}),
        ...(project ? { project_uuid: project.uuid } : {}),
        // accessible: keep the quick-add category list (and its offering_count)
        // in sync with the catalog by hiding offerings the current user cannot
        // order (e.g. restricted to roles they do not hold).
        accessible: true,
        // Count one entry per cloud for its tenants' VMs and volumes, as
        // the offering list shows them.
        collapse_child_offerings: true,
        field: ['uuid', 'title', 'offering_count', 'icon', 'group'],
        offering_name,
      },
    }),
  );

export const fetchOfferingsByPage = async (
  customer: Customer,
  project: Project,
  category: Category,
  search: string,
  page: number,
  pageSize: number,
  importable: boolean = false,
) => {
  const query = {
    ...(customer ? { allowed_customer_uuid: customer.uuid } : {}),
    ...(project ? { project_uuid: project.uuid } : {}),
    category_uuid: category.uuid,
    name: search,
    field: [
      'uuid',
      'category_uuid',
      'category_title',
      'customer_uuid',
      'customer_name',
      'name',
      'description',
      'image',
      'state',
      'paused_reason',
      'plans',
    ] as const,
    state: ['Active', 'Paused'] satisfies OfferingState[],
    page,
    page_size: pageSize,
  };
  // accessible: hide offerings the current user cannot order (matches the
  // catalog); skipped for the provider "importable" flow which lists the
  // provider's own offerings.
  const response = importable
    ? await marketplaceProviderOfferingsList({
        query: { ...query, importable: 'true' },
      })
    : await marketplacePublicOfferingsList({
        query: {
          ...query,
          accessible: true,
          // One entry per cloud for its tenants' VMs and volumes.
          collapse_child_offerings: true,
        },
      });
  if (Array.isArray(response.data)) {
    // itemCount must be the TOTAL number of matching offerings (from the
    // 'x-result-count' header), not the length of this page. It seeds
    // InfiniteLoader's item count; using the page length made it believe
    // every item was already loaded, so categories with more than one page
    // of offerings never fetched pages 2+ and silently capped at page_size.
    const total = fetchResultCount(response);
    return {
      pageElements: response.data,
      itemCount: Number.isNaN(total) ? response.data.length : total,
    };
  } else {
    return {
      pageElements: [],
      itemCount: 0,
    };
  }
};

export const fetchLastNOfferings = async (
  customer: Customer,
  project: Project,
  page_size = 5,
) => {
  const offerings = (
    await marketplacePublicOfferingsList({
      query: {
        page: 1,
        page_size,
        ...(customer ? { allowed_customer_uuid: customer.uuid } : {}),
        ...(project ? { project_uuid: project.uuid } : {}),
        // accessible: hide offerings the current user cannot order (matches the
        // catalog) from the "Recently added offerings" quick-add shortcut.
        accessible: true,
        collapse_child_offerings: true,
        field: [
          'uuid',
          'category_uuid',
          'category_title',
          'customer_uuid',
          'customer_name',
          'name',
          'description',
          'image',
          'state',
          'paused_reason',
          'plans',
        ],
        state: ['Active', 'Paused'],
        o: ['-created'],
      },
    })
  ).data;
  return offerings;
};

// The app's focus ring (src/tailwind.css) is drawn outside its element, and
// the scrolling panels clip what overflows them, so a full-width row lost
// most of its ring. Rows draw it inset instead, as menu rows do.
export const SELECTABLE_ROW_FOCUS_RING_CLASSNAME =
  'focus-visible:outline-offset-[calc(var(--focus-ring-width)*-1)]';

/** A list row with only an onClick might render as a plain <li>:
 * clickable, but the keyboard can neither reach nor activate it. These props
 * make the row a control without changing a class, so the list looks the same.
 * `disabled` rows stay out of the tab order -- there is nothing to activate. */
export const getSelectableRowProps = (
  onSelect: () => void,
  disabled?: boolean,
) =>
  disabled
    ? { onClick: undefined }
    : {
        role: 'button',
        tabIndex: 0,
        onClick: onSelect,
        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onSelect();
          }
        },
      };
