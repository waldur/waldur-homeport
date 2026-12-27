import { CaretLeftIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useRouter } from '@uirouter/react';
import classNames from 'classnames';
import {
  FunctionComponent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ProviderOfferingDetails as Offering,
  PublicOfferingDetails,
} from 'waldur-js-client';

import { Badge, LinkButton, Tooltip } from 'waldur-ui';

import { SHORT_STALE_TIME } from '@/core/constants';
import { ImagePlaceholder } from '@/core/ImagePlaceholder';
import { markdownToPlainText } from '@/core/sanitize';
import { truncate } from '@/core/utils';
import { translate } from '@/i18n';
import { isTenantUsable } from '@/marketplace/deploy/aggregateOffering';
import { getItemAbbreviation } from '@/navigation/workspace/context-selector/utils';

import {
  PROJECT_TENANTS_UUID,
  RECENTLY_ADDED_OFFERINGS_UUID,
} from './constants';
import {
  fetchCloudEntries,
  fetchOfferingsByPage,
  getSelectableRowProps,
  SELECTABLE_ROW_FOCUS_RING_CLASSNAME,
} from './utils';

const VIRTUALIZED_SELECTOR_PAGE_SIZE = 20;

type ProviderOfferingResponse = Awaited<
  ReturnType<typeof fetchOfferingsByPage>
>['pageElements'];

/** What a row shows; only a project's tenants have a scope and a parent. */
type OfferingRow = Pick<
  PublicOfferingDetails,
  'uuid' | 'name' | 'description' | 'image' | 'state' | 'paused_reason'
> &
  Partial<
    Pick<PublicOfferingDetails, 'scope_name' | 'scope_state' | 'parent_name'>
  >;

const EmptyOfferingListPlaceholder: FunctionComponent = () => (
  <div className="flex items-center justify-center min-w-1/2 max-lg:w-full h-full text-secondary ellipsis">
    {translate('There are no offerings.')}
  </div>
);

/**
 * A tenant's own VM or volume offering. A cloud's offering has a scope too, its
 * service settings, whose state says nothing about ordering.
 */
const isTenantOffering = (item?: OfferingRow) =>
  Boolean(item?.scope_name && item.parent_name);

/** A tenant's entry is told apart by its cloud; others by their description. */
const getOfferingSubtitle = (item: OfferingRow) =>
  isTenantOffering(item)
    ? item.parent_name
    : truncate(markdownToPlainText(item.description), 120);

const LoadingRow: FunctionComponent = () => (
  <div className="relative block py-4 px-6 text-center">
    <span className="text-quaternary">{translate('Fetching')}</span>
  </div>
);

const OfferingListItem: FunctionComponent<{
  item: OfferingRow;
  onClick: (item: OfferingRow) => void;
  selectedItem?: OfferingRow;
}> = ({ item, onClick, selectedItem }) => {
  const abbreviation = useMemo(() => getItemAbbreviation(item), [item]);
  const isPaused = item.state === 'Paused';
  const isUsable = !isTenantOffering(item) || isTenantUsable(item);
  const isDisabled = isPaused || !isUsable;
  const isSelected = selectedItem && item.uuid === selectedItem.uuid;

  return (
    <Tooltip
      label={
        isPaused
          ? item.paused_reason || item.state
          : isUsable
            ? undefined
            : translate('This private cloud cannot take new resources.')
      }
    >
      <span>
        <div
          data-uuid={item.uuid}
          // The waldur-integration-testing suite selects offerings by this
          // (docs/e2e-locators.md).
          data-testid="offering-item"
          className={classNames(
            'relative block py-4 px-6 border-0 transition-colors',
            SELECTABLE_ROW_FOCUS_RING_CLASSNAME,
            isDisabled
              ? 'bg-secondary opacity-50 cursor-not-allowed'
              : isSelected
                ? 'cursor-pointer bg-tertiary'
                : 'cursor-pointer bg-primary hover:bg-secondary',
          )}
          {...getSelectableRowProps(() => onClick(item), isDisabled)}
        >
          <div className="flex items-center self-stretch gap-2.5">
            {item.image ? (
              <div className="size-10 shrink-0 inline-flex items-center justify-center rounded-md overflow-hidden">
                <img
                  src={item.image}
                  alt="offering"
                  className="size-full object-contain"
                />
              </div>
            ) : (
              <ImagePlaceholder width="40px" height="40px">
                {abbreviation && (
                  <span className="text-sm font-medium">{abbreviation}</span>
                )}
              </ImagePlaceholder>
            )}
            {/* A flex child keeps its content width unless min-width is 0,
                which would stop `ellipsis` from truncating long text. */}
            <div className="min-w-0">
              <h5
                className={classNames(
                  'ellipsis mb-1',
                  isDisabled ? 'text-quinary' : 'text-primary',
                )}
              >
                {item.name}
              </h5>
              <p className="ellipsis text-xs mb-0 text-quaternary">
                {getOfferingSubtitle(item)}
              </p>
            </div>
            {!isUsable && (
              <Badge
                variant="danger"
                shape="pill"
                tone="outline"
                className="ms-auto shrink-0"
              >
                {item.scope_state}
              </Badge>
            )}
          </div>
        </div>
      </span>
    </Tooltip>
  );
};

/**
 * Follows the offerings when none of them is the project's tenant. A cloud it has no tenant in
 * leads to ordering one; a cloud it has some in (the search matched the cloud,
 * not the tenant) leads to the order form, which asks for the tenant.
 */
const CloudEntries: FunctionComponent<{
  customer;
  project;
  category;
  filter: string;
  /** Nothing is listed above, so say when there is nothing here either. */
  isAlone: boolean;
  onClick: (item: OfferingRow) => void;
}> = ({ customer, project, category, filter, isAlone, onClick }) => {
  const { data, isPending } = useQuery({
    queryKey: [
      'MarketplacePopupCloudEntries',
      customer?.uuid,
      project.uuid,
      category.uuid,
      filter,
    ],
    queryFn: () => fetchCloudEntries(customer, project, category, filter),
    staleTime: SHORT_STALE_TIME,
  });
  if (isPending) return isAlone ? <LoadingRow /> : null;
  if (!data?.length) return isAlone ? <EmptyOfferingListPlaceholder /> : null;

  const withTenants = data.filter((item) => item.aggregated_offering_count > 0);
  const withoutTenants = data.filter(
    (item) => item.aggregated_offering_count === 0,
  );
  return (
    <>
      {withTenants.map((item) => (
        <OfferingListItem key={item.uuid} item={item} onClick={onClick} />
      ))}
      {withoutTenants.length > 0 && (
        <>
          <p className="text-secondary text-sm mx-6 my-3">
            {translate(
              'This project has no private cloud in these clouds yet. Order one first:',
            )}
          </p>
          {withoutTenants.map((item) => (
            <OfferingListItem
              key={item.uuid}
              item={{
                ...item,
                uuid: item.parent_uuid,
                name: item.parent_name,
                description: translate('Order a private cloud'),
              }}
              onClick={onClick}
            />
          ))}
        </>
      )}
    </>
  );
};

interface OfferingsPanelProps {
  lastOfferings: ProviderOfferingResponse;
  customer;
  project;
  category;
  filter;
  goBack;
  importable?: boolean;
  selectable?: boolean;
  onSelect?: (offering: Offering) => void;
}

export const OfferingsPanel: FunctionComponent<OfferingsPanelProps> = ({
  lastOfferings,
  customer,
  project,
  category,
  filter,
  goBack,
  importable,
  selectable,
  onSelect,
}) => {
  const [selectedOffering, selectOffering] = useState<OfferingRow>();
  const router = useRouter();
  const parentRef = useRef<HTMLDivElement>(null);

  const handleOfferingClick = useCallback(
    (offering: OfferingRow) => {
      selectOffering(offering);
      if (onSelect) onSelect(offering as Offering);
      if (!selectable) {
        router.stateService.go('marketplace-offering-public', {
          offering_uuid: offering.uuid,
        });
      }
    },
    [router, onSelect, selectable],
  );

  // Pagination state. `items` is sparse — entries land as their parent page
  // resolves. `itemCount === null` until the first page request returns
  // (lets us delay the "no offerings" empty-state decision until we know).
  const [items, setItems] = useState<Array<ProviderOfferingResponse[number]>>(
    [],
  );
  const [itemCount, setItemCount] = useState<number | null>(null);
  // Pages that are currently fetching OR already settled. Tracked outside
  // React state because we read it inside `loadPage` synchronously to dedupe.
  const inFlightPages = useRef<Set<number>>(new Set());

  const fetchPage = useCallback(
    async (pageIndex: number) => {
      if (category && category.uuid === RECENTLY_ADDED_OFFERINGS_UUID) {
        return {
          pageElements: lastOfferings,
          itemCount: lastOfferings.length,
        };
      }
      if (!category) {
        return { pageElements: [], itemCount: 0 };
      }
      const page = await fetchOfferingsByPage(
        customer,
        project,
        category,
        filter,
        pageIndex + 1,
        VIRTUALIZED_SELECTOR_PAGE_SIZE,
        importable,
      );
      return {
        pageElements: page.pageElements,
        itemCount: page.itemCount,
      };
    },
    [category, customer, project, filter, importable, lastOfferings],
  );

  const loadPage = useCallback(
    async (pageIndex: number) => {
      const pages = inFlightPages.current;
      if (pages.has(pageIndex)) return;
      pages.add(pageIndex);
      const { pageElements, itemCount: total } = await fetchPage(pageIndex);
      // The project, category or search changed meanwhile: these rows would
      // replace the current ones, and can be another project's tenants.
      if (inFlightPages.current !== pages) return;
      setItemCount(total);
      setItems((prev) => {
        // The first page tells us how many total items exist; grow `items`
        // to that length so virtualizer can compute holes against the
        // real size, not just what we've loaded so far.
        const next =
          prev.length < total
            ? prev.concat(new Array(total - prev.length))
            : prev.slice();
        const base = pageIndex * VIRTUALIZED_SELECTOR_PAGE_SIZE;
        for (let i = 0; i < pageElements.length; i++) {
          next[base + i] = pageElements[i];
        }
        return next;
      });
    },
    [fetchPage],
  );

  // Reset pagination state when the dataset identity changes.
  const datasetKey = `${filter}-${customer?.uuid}-${project?.uuid}-${category?.uuid}`;
  useEffect(() => {
    inFlightPages.current = new Set();
    setItems([]);
    setItemCount(null);
    parentRef.current?.scrollTo({ top: 0 });
    void loadPage(0);
  }, [datasetKey, loadPage]);

  const count = itemCount ?? items.length;

  // Other offerings can share the category, so its having rows does not mean
  // the project has a tenant in it.
  const showCloudEntries =
    Boolean(project) &&
    !importable &&
    category?.uuid !== RECENTLY_ADDED_OFFERINGS_UUID &&
    category?.uuid !== PROJECT_TENANTS_UUID &&
    itemCount !== null &&
    !items.some(isTenantOffering);

  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 72,
    overscan: 5,
  });

  const virtualItems = virtualizer.getVirtualItems();

  useEffect(() => {
    const unrenderedPages = new Set<number>();
    for (const virtualItem of virtualItems) {
      if (!items[virtualItem.index]) {
        unrenderedPages.add(
          Math.floor(virtualItem.index / VIRTUALIZED_SELECTOR_PAGE_SIZE),
        );
      }
    }
    for (const page of unrenderedPages) {
      void loadPage(page);
    }
  }, [virtualItems, items, loadPage]);

  return (
    <div
      // The waldur-integration-testing suite scopes offerings by this
      // (docs/e2e-locators.md).
      data-testid="offering-listing"
      className="w-full lg:w-1/2 lg:basis-1/2 flex flex-col h-full"
    >
      <LinkButton
        className="flex lg:hidden items-center gap-2 font-medium p-1.5 ms-4 my-1.5 shrink-0"
        onClick={goBack}
      >
        <CaretLeftIcon size={14} weight="bold" />
        {translate('Go back to categories')}
      </LinkButton>
      <div className="block lg:hidden border-b border-secondary mx-6 shrink-0" />
      <h6 className="text-secondary font-medium mt-3 mb-1.5 ms-6 shrink-0">
        {translate('Offerings')}
      </h6>
      {itemCount === 0 && !showCloudEntries ? (
        <EmptyOfferingListPlaceholder />
      ) : (
        <div
          ref={parentRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden"
        >
          <div
            className="relative w-full"
            style={{ height: `${virtualizer.getTotalSize()}px` }}
          >
            {virtualItems.map((virtualItem) => {
              const item = items[virtualItem.index];
              return (
                <div
                  key={virtualItem.key}
                  data-index={virtualItem.index}
                  ref={virtualizer.measureElement}
                  className="absolute w-full top-0 start-0"
                  style={{ transform: `translateY(${virtualItem.start}px)` }}
                >
                  {item ? (
                    <OfferingListItem
                      item={item}
                      selectedItem={selectedOffering}
                      onClick={handleOfferingClick}
                    />
                  ) : (
                    <LoadingRow />
                  )}
                </div>
              );
            })}
          </div>
          {showCloudEntries && (
            <CloudEntries
              customer={customer}
              project={project}
              category={category}
              filter={filter}
              isAlone={itemCount === 0}
              onClick={handleOfferingClick}
            />
          )}
        </div>
      )}
    </div>
  );
};
