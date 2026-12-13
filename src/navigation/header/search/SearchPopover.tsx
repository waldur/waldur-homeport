import { LockIcon, PlusIcon, XIcon } from '@phosphor-icons/react';
import classNames from 'classnames';
import { groupBy } from 'es-toolkit';
import { Fragment, ReactNode, useCallback } from 'react';

import {
  Badge,
  BaseButton,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from 'waldur-ui';

import {
  formatAdminLocationBreadcrumb,
  SearchableAdminItem,
} from '@/administration/settings/registry';
import { formatPhoneNumber } from '@/core/utils';
import { translate } from '@/i18n';

import { useFavoritePages } from '../favorite-pages/FavoritePageService';

import {
  CALL_GROUPS,
  CallSearchItem,
  getSearchPlaceholder,
  MARKETPLACE_LAYOUT,
  SearchGroup,
  SearchLayout,
} from './callSearch';
import { IpMatch } from './ipMatch';
import { NoResult } from './NoResult';
import { RecentSearchItem } from './RecentSearchItem';
import { useRecentSearch } from './RecentSearchService';
import { SearchInput } from './SearchInput';
import { SearchItem } from './SearchItem';
import { UserSearchImpersonateAction } from './UserSearchImpersonateAction';
import { CallSearchResult, SearchResult, UsersSearchResult } from './useSearch';

interface SearchPopoverProps {
  result: SearchResult;
  /** Proposals, calls and reviews; left out where they are not searched. */
  callResult?: CallSearchResult;
  /** Which groups are searched and in which order. */
  layout?: SearchLayout;
  usersResult: UsersSearchResult;
  adminResults: SearchableAdminItem[];
  query: string;
  show?: boolean;
  setQuery;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isStaffOrSupportUser: boolean;
  close(): void;
}

interface TabContentProps
  extends
    Partial<ReturnType<typeof useFavoritePages>>,
    Partial<ReturnType<typeof useRecentSearch>> {
  result: SearchResult;
  callResult?: CallSearchResult;
  layout?: SearchLayout;
  adminResults?: SearchableAdminItem[];
  isStaffOrSupportUser?: boolean;
  clearSearch(): void;
  close(): void;
}

// Open the tab that lists the object whose address matched the search.
const ipMatchParams = (match?: IpMatch | null) => {
  const params: Record<string, string> = {};
  if (match?.tab) params.tab = match.tab;
  if (match?.object) params.object = match.object;
  return params;
};

const SectionTitle = ({ title, className = '' }) => (
  <h6
    className={classNames('text-secondary font-medium mb-2.5 mx-4', className)}
  >
    {title}
  </h6>
);

const SectionNoResult = () => (
  <p className="text-quaternary mb-4 mx-4">{translate('No result found')}</p>
);

const formatAdminItemSubtitle = (item: SearchableAdminItem) => {
  const breadcrumb = formatAdminLocationBreadcrumb(item.location);
  if (item.kind === 'page' || !item.description) {
    return breadcrumb;
  }
  return `${breadcrumb} • ${item.description}`;
};

const AdminSearchResultItem = ({
  item,
  isFavorite,
  addFavoritePage,
  removeFavorite,
  addRecentSearch,
  close,
}: {
  item: SearchableAdminItem;
  isFavorite?: ReturnType<typeof useFavoritePages>['isFavorite'];
  addFavoritePage?: ReturnType<typeof useFavoritePages>['addFavoritePage'];
  removeFavorite?: ReturnType<typeof useFavoritePages>['removeFavorite'];
  addRecentSearch?: ReturnType<typeof useRecentSearch>['addRecentSearch'];
  close(): void;
}) => (
  <SearchItem
    key={item.id}
    to={item.location.state}
    params={item.location.params}
    title={item.title}
    subtitle={formatAdminItemSubtitle(item)}
    badge={
      item.key ? (
        <Badge variant="neutral" size="sm" tone="outline">
          {item.key}
        </Badge>
      ) : (
        <Badge variant="secondary" size="sm" tone="outline">
          {translate('Page')}
        </Badge>
      )
    }
    isFavorite={isFavorite}
    addFavoritePage={addFavoritePage}
    removeFavorite={removeFavorite}
    onClick={(searchItem) => {
      addRecentSearch?.(searchItem, 'admin');
      close();
    }}
  />
);

const GROUP_TITLES: Record<SearchGroup, () => string> = {
  proposals: () => translate('Proposals'),
  calls: () => translate('Calls'),
  reviews: () => translate('Reviews'),
  organizations: () => translate('Organizations'),
  projects: () => translate('Projects'),
  resources: () => translate('Resources'),
};

const RECENT_TYPES = {
  proposals: 'proposal',
  calls: 'call',
  reviews: 'review',
} as const;

type CallGroup = keyof typeof RECENT_TYPES;

const isCallGroup = (group: SearchGroup): group is CallGroup =>
  CALL_GROUPS.includes(group);

const callGroupData = (
  callResult: CallSearchResult | undefined,
  group: CallGroup,
): { items: CallSearchItem[]; count: number | undefined } => ({
  items: callResult?.data?.[group] ?? [],
  count: callResult?.data?.[`${group}Count`],
});

const CallSearchItems = ({
  group,
  items,
  isFavorite,
  addFavoritePage,
  removeFavorite,
  addRecentSearch,
  close,
}: Pick<
  TabContentProps,
  'isFavorite' | 'addFavoritePage' | 'removeFavorite' | 'addRecentSearch'
> & {
  group: CallGroup;
  items: CallSearchItem[];
  close(): void;
}) =>
  items.map((item) => (
    <SearchItem
      key={item.uuid}
      to={item.to}
      params={item.params}
      title={item.title}
      subtitle={item.subtitle}
      isFavorite={isFavorite}
      addFavoritePage={addFavoritePage}
      removeFavorite={removeFavorite}
      onClick={(searchItem) => {
        addRecentSearch?.(searchItem, RECENT_TYPES[group]);
        close();
      }}
    />
  ));

/** A group's first three in All results. */
const CallGroupSection = ({
  group,
  callResult,
  ...props
}: Pick<
  TabContentProps,
  'isFavorite' | 'addFavoritePage' | 'removeFavorite' | 'addRecentSearch'
> & {
  group: CallGroup;
  callResult?: CallSearchResult;
  close(): void;
}) => {
  const { items, count } = callGroupData(callResult, group);
  return count ? (
    <CallSearchItems group={group} items={items.slice(0, 3)} {...props} />
  ) : (
    <SectionNoResult />
  );
};

const CallGroupTabContent = ({
  group,
  callResult,
  clearSearch,
  isFavorite,
  addFavoritePage,
  removeFavorite,
  addRecentSearch,
  close,
}: TabContentProps & { group: CallGroup }) => {
  const { items, count } = callGroupData(callResult, group);
  return (
    <>
      {count ? (
        <div className="py-4">
          <CallSearchItems
            group={group}
            items={items}
            isFavorite={isFavorite}
            addFavoritePage={addFavoritePage}
            removeFavorite={removeFavorite}
            addRecentSearch={addRecentSearch}
            close={close}
          />
        </div>
      ) : null}
      <NoResult
        isVisible={!items.length && callResult?.status !== 'pending'}
        callback={clearSearch}
      />
    </>
  );
};

const AllResultsTabContent = ({
  result,
  callResult,
  layout = MARKETPLACE_LAYOUT,
  adminResults,
  isStaffOrSupportUser,
  clearSearch,
  favPages,
  addCurrentPageFavorite,
  isCurrentPageFavorite,
  addFavoritePage,
  removeFavorite,
  isFavorite,
  recentSearchItems,
  addRecentSearch,
  clearRecentSearches,
  close,
}: TabContentProps) => {
  const hasAnyResults = Boolean(
    result.data?.resultsCount ||
    callResult?.data?.resultsCount ||
    adminResults?.length,
  );
  const searchedAll =
    result.status !== 'pending' &&
    (!layout.searchesCalls || callResult?.status !== 'pending');
  // At most three of each group here, each in full on its own tab.
  const sections: Record<Exclude<SearchGroup, CallGroup>, ReactNode> = {
    organizations: (
      <>
        {result.data?.customersCount ? (
          result.data.customers.slice(0, 3).map((item) => (
            <SearchItem
              key={item.uuid}
              to="organization.dashboard"
              params={{ uuid: item.uuid }}
              title={item.name}
              subtitle={item.abbreviation}
              image={item.image}
              isFavorite={isFavorite}
              addFavoritePage={addFavoritePage}
              removeFavorite={removeFavorite}
              onClick={(item) => {
                addRecentSearch(item, 'organization');
                close();
              }}
            />
          ))
        ) : (
          <SectionNoResult />
        )}
      </>
    ),
    projects: (
      <>
        {result.data?.projectsCount ? (
          result.data.projects.slice(0, 3).map((item) => (
            <SearchItem
              key={item.uuid}
              to="project.dashboard"
              params={{
                uuid: item.uuid,
                customer_uuid: item.customer_uuid, // only for the resources filter
                customer_name: item.customer_name, // only for the resources filter
              }}
              title={item.name}
              subtitle={item.customer_name}
              image={item.image}
              isFavorite={isFavorite}
              addFavoritePage={addFavoritePage}
              removeFavorite={removeFavorite}
              onClick={(item) => {
                addRecentSearch(item, 'project');
                close();
              }}
            />
          ))
        ) : (
          <SectionNoResult />
        )}
      </>
    ),
    resources: (
      <>
        {result.data?.resourcesCount ? (
          result.data.resources.slice(0, 3).map((resource, resourceIndex) => (
            <SearchItem
              key={resourceIndex}
              to="marketplace-resource-details"
              params={{
                resource_uuid: resource.uuid,
                project_uuid: resource.project_uuid, // only for the resources filter
                project_name: resource.project_name, // only for the resources filter
                customer_uuid: resource.customer_uuid, // only for the resources filter
                customer_name: resource.customer_name, // only for the resources filter
              }}
              image={resource.offering_thumbnail}
              title={resource.name}
              subtitle={`${resource.customer_name} / ${resource.project_name} / ${resource.category_title}`}
              linkParams={ipMatchParams(resource.ip_match)}
              detail={resource.ip_match?.label}
              isFavorite={isFavorite}
              addFavoritePage={addFavoritePage}
              removeFavorite={removeFavorite}
              onClick={(item) => {
                addRecentSearch(item, 'resource');
                close();
              }}
            />
          ))
        ) : (
          <SectionNoResult />
        )}
      </>
    ),
  };
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2">
      <div className="py-4">
        {Boolean(recentSearchItems?.length) && (
          <div className="mb-2.5">
            <div className="flex items-center justify-between mx-4 mb-2.5">
              <h6 className="text-secondary font-medium mb-0">
                {translate('Recent')}
              </h6>
              <BaseButton
                variant="text-secondary"
                onClick={clearRecentSearches}
                iconNode={<XIcon weight="bold" />}
                label={translate('Clear')}
                size="sm"
              />
            </div>
            {recentSearchItems.map((item) => (
              <RecentSearchItem key={item.id} item={item} />
            ))}
          </div>
        )}
        <div className="mb-2.5">
          <SectionTitle title={translate('Favorites')} />
          {favPages.length > 0 ? (
            favPages.map((page) => (
              <SearchItem
                key={page.id}
                to={page.state}
                params={page.params}
                title={page.title}
                subtitle={page.subtitle}
                image={page.image}
                isFavorite={isFavorite} // always true
                removeFavorite={removeFavorite}
                onClick={close}
              />
            ))
          ) : (
            <SectionNoResult />
          )}
          {!isCurrentPageFavorite && (
            <BaseButton
              variant="text-primary"
              className="ms-4"
              onClick={addCurrentPageFavorite}
              label={translate('Add current page')}
              iconNode={<PlusIcon weight="bold" />}
              size="lg"
            />
          )}
        </div>
      </div>
      <div className="bg-secondary pb-4">
        {hasAnyResults ? (
          <>
            {layout.groups.map((group, index) => (
              <div
                key={group}
                className={index === 0 ? 'mb-2.5 mt-4' : 'mb-2.5'}
              >
                <SectionTitle title={GROUP_TITLES[group]()} />
                {isCallGroup(group) ? (
                  <CallGroupSection
                    group={group}
                    callResult={callResult}
                    isFavorite={isFavorite}
                    addFavoritePage={addFavoritePage}
                    removeFavorite={removeFavorite}
                    addRecentSearch={addRecentSearch}
                    close={close}
                  />
                ) : (
                  sections[group]
                )}
              </div>
            ))}
            {isStaffOrSupportUser && Boolean(adminResults?.length) && (
              <div>
                <SectionTitle title={translate('Administration')} />
                {adminResults.slice(0, 3).map((item) => (
                  <AdminSearchResultItem
                    key={item.id}
                    item={item}
                    isFavorite={isFavorite}
                    addFavoritePage={addFavoritePage}
                    removeFavorite={removeFavorite}
                    addRecentSearch={addRecentSearch}
                    close={close}
                  />
                ))}
              </div>
            )}
          </>
        ) : null}
        <NoResult
          isVisible={!hasAnyResults && searchedAll}
          callback={clearSearch}
        />
      </div>
    </div>
  );
};

const OrganizationsTabContent = ({
  result,
  clearSearch,
  isFavorite,
  addFavoritePage,
  removeFavorite,
  addRecentSearch,
  close,
}: TabContentProps) => {
  return (
    <>
      {result.data?.customersCount ? (
        <div className="py-4">
          {result.data.customers.map((item) => (
            <SearchItem
              key={item.uuid}
              to="organization.dashboard"
              params={{ uuid: item.uuid }}
              title={item.name}
              subtitle={item.abbreviation}
              image={item.image}
              isFavorite={isFavorite}
              addFavoritePage={addFavoritePage}
              removeFavorite={removeFavorite}
              onClick={(item) => {
                addRecentSearch(item, 'organization');
                close();
              }}
            />
          ))}
        </div>
      ) : null}
      <NoResult
        isVisible={
          !result.data?.customers?.length && result.status !== 'pending'
        }
        callback={clearSearch}
      />
    </>
  );
};

const ProjectsTabContent = ({
  result,
  clearSearch,
  isFavorite,
  addFavoritePage,
  removeFavorite,
  addRecentSearch,
  close,
}: TabContentProps) => {
  return (
    <>
      {result.data?.projectsCount ? (
        <div className="py-4">
          {result.data.projects.map((item) => (
            <SearchItem
              key={item.uuid}
              to="project.dashboard"
              params={{
                uuid: item.uuid,
                customer_uuid: item.customer_uuid, // only for the resources filter
                customer_name: item.customer_name, // only for the resources filter
              }}
              title={item.name}
              subtitle={item.customer_name}
              image={item.image}
              isFavorite={isFavorite}
              addFavoritePage={addFavoritePage}
              removeFavorite={removeFavorite}
              onClick={(item) => {
                addRecentSearch(item, 'project');
                close();
              }}
            />
          ))}
        </div>
      ) : null}
      <NoResult
        isVisible={
          !result.data?.projects?.length && result.status !== 'pending'
        }
        callback={clearSearch}
      />
    </>
  );
};

const ResourcesTabContent = ({
  result,
  clearSearch,
  isFavorite,
  addFavoritePage,
  removeFavorite,
  addRecentSearch,
  close,
}: TabContentProps) => {
  const resourceGroups = result.data?.resources
    ? groupBy(result.data.resources, (item) => item.category_title)
    : null;
  const hasResourceGroups = Object.keys(resourceGroups ?? {}).length > 0;
  return (
    <>
      {hasResourceGroups ? (
        <div className="py-4">
          {Object.keys(resourceGroups).map((item, categoryIndex) => (
            <Fragment key={categoryIndex}>
              <SectionTitle title={item} className="mt-2.5" />
              {resourceGroups[item].map((resource, resourceIndex) => (
                <SearchItem
                  key={resourceIndex}
                  to="marketplace-resource-details"
                  params={{
                    resource_uuid: resource.uuid,
                    project_uuid: resource.project_uuid, // only for the resources filter
                    project_name: resource.project_name, // only for the resources filter
                    customer_uuid: resource.customer_uuid, // only for the resources filter
                    customer_name: resource.customer_name, // only for the resources filter
                  }}
                  image={resource.offering_thumbnail}
                  title={resource.name}
                  subtitle={`${resource.customer_name} / ${resource.project_name}`}
                  linkParams={ipMatchParams(resource.ip_match)}
                  detail={resource.ip_match?.label}
                  isFavorite={isFavorite}
                  addFavoritePage={addFavoritePage}
                  removeFavorite={removeFavorite}
                  onClick={(item) => {
                    addRecentSearch(item, 'resource');
                    close();
                  }}
                />
              ))}
            </Fragment>
          ))}
        </div>
      ) : null}
      <NoResult
        isVisible={!hasResourceGroups && result.status !== 'pending'}
        callback={clearSearch}
      />
    </>
  );
};

const formatUserSubtitle = (user) => {
  const parts: string[] = [];

  // Status first
  parts.push(
    user.is_active ? `✓ ${translate('Active')}` : `✗ ${translate('Inactive')}`,
  );

  if (user.email) parts.push(user.email);
  const formattedPhone = formatPhoneNumber(user.phone_number);
  if (formattedPhone) parts.push(formattedPhone);
  if (user.organization) parts.push(user.organization);

  const orgRoles = user.permissions?.filter((p) => p.scope_type === 'customer');
  const projectRoles = user.permissions?.filter(
    (p) => p.scope_type === 'project',
  );

  if (orgRoles?.length > 0) {
    parts.push(
      translate('{count} org role(s)', { count: orgRoles.length.toString() }),
    );
  }
  if (projectRoles?.length > 0) {
    parts.push(
      translate('{count} project role(s)', {
        count: projectRoles.length.toString(),
      }),
    );
  }

  return parts.join(' • ');
};

const UsersTabContent = ({
  usersResult,
  clearSearch,
  addRecentSearch,
  close,
}: {
  usersResult: UsersSearchResult;
  clearSearch(): void;
  addRecentSearch(item, type): void;
  close(): void;
}) => {
  return (
    <>
      {usersResult?.data?.usersCount ? (
        <div className="py-4">
          {usersResult.data.users.map((user) => (
            <SearchItem
              key={user.uuid}
              to="support-user-manage"
              params={{ user_uuid: user.uuid }}
              title={user.full_name || user.email}
              subtitle={formatUserSubtitle(user)}
              actions={<UserSearchImpersonateAction row={user} close={close} />}
              onClick={(item) => {
                addRecentSearch(item, 'user');
                close();
              }}
            />
          ))}
        </div>
      ) : null}
      <NoResult
        isVisible={
          !usersResult?.data?.usersCount && usersResult?.status !== 'pending'
        }
        callback={clearSearch}
      />
    </>
  );
};

const AdminTabContent = ({
  adminResults,
  query,
  clearSearch,
  isFavorite,
  addFavoritePage,
  removeFavorite,
  addRecentSearch,
  close,
}: {
  adminResults: SearchableAdminItem[];
  query: string;
  clearSearch(): void;
  isFavorite: ReturnType<typeof useFavoritePages>['isFavorite'];
  addFavoritePage: ReturnType<typeof useFavoritePages>['addFavoritePage'];
  removeFavorite: ReturnType<typeof useFavoritePages>['removeFavorite'];
  addRecentSearch: ReturnType<typeof useRecentSearch>['addRecentSearch'];
  close(): void;
}) => {
  return (
    <>
      {adminResults?.length ? (
        <div className="py-4">
          {adminResults.map((item) => (
            <AdminSearchResultItem
              key={item.id}
              item={item}
              isFavorite={isFavorite}
              addFavoritePage={addFavoritePage}
              removeFavorite={removeFavorite}
              addRecentSearch={addRecentSearch}
              close={close}
            />
          ))}
        </div>
      ) : null}
      <NoResult
        isVisible={!adminResults?.length && Boolean(query?.trim())}
        callback={clearSearch}
      />
    </>
  );
};

export const SearchPopover = ({
  result,
  callResult,
  layout = MARKETPLACE_LAYOUT,
  usersResult,
  adminResults,
  query,
  setQuery,
  activeTab,
  setActiveTab,
  isStaffOrSupportUser,
  close,
}: SearchPopoverProps) => {
  const {
    favPages,
    isCurrentPageFavorite,
    addCurrentPageFavorite,
    addFavoritePage,
    removeFavorite,
    isFavorite,
  } = useFavoritePages();

  const clearSearch = useCallback(() => {
    setQuery('');
  }, [setQuery]);

  const { recentSearchItems, addRecentSearch, clearRecentSearches } =
    useRecentSearch();

  const groupsCount =
    result.data?.resultsCount !== undefined ||
    callResult?.data?.resultsCount !== undefined
      ? (result.data?.resultsCount ?? 0) + (callResult?.data?.resultsCount ?? 0)
      : undefined;
  const totalResultsCount =
    groupsCount !== undefined
      ? groupsCount + adminResults.length
      : adminResults.length > 0
        ? adminResults.length
        : undefined;
  const groupCounts: Record<SearchGroup, number | undefined> = {
    organizations: result.data?.customersCount,
    projects: result.data?.projectsCount,
    resources: result.data?.resourcesCount,
    proposals: callResult?.data?.proposalsCount,
    calls: callResult?.data?.callsCount,
    reviews: callResult?.data?.reviewsCount,
  };
  const tabProps = {
    result,
    callResult,
    clearSearch,
    addRecentSearch,
    isFavorite,
    addFavoritePage,
    removeFavorite,
    close,
  };
  const groupContent = (group: SearchGroup) => {
    if (isCallGroup(group)) {
      return <CallGroupTabContent group={group} {...tabProps} />;
    }
    if (group === 'organizations') {
      return <OrganizationsTabContent {...tabProps} />;
    }
    if (group === 'projects') {
      return <ProjectsTabContent {...tabProps} />;
    }
    return <ResourcesTabContent {...tabProps} />;
  };

  return (
    <div className="pt-4">
      <SearchInput
        query={query}
        setQuery={setQuery}
        placeholder={getSearchPlaceholder(layout)}
        isLoading={
          result.isLoading ||
          result.isRefetching ||
          Boolean(callResult?.isLoading || callResult?.isRefetching)
        }
        className="px-4 mb-5"
      />

      <Tabs
        mount="all"
        value={activeTab}
        onValueChange={(key) => setActiveTab(key)}
      >
        <TabsList scrollable>
          <TabsTrigger className="ms-4" value="all" count={totalResultsCount}>
            {translate('All results')}
          </TabsTrigger>
          {layout.groups.map((group, index) => (
            <TabsTrigger
              key={group}
              className={
                !isStaffOrSupportUser && index === layout.groups.length - 1
                  ? 'me-4'
                  : undefined
              }
              value={group}
              count={groupCounts[group]}
            >
              {GROUP_TITLES[group]()}
            </TabsTrigger>
          ))}
          {isStaffOrSupportUser && (
            <>
              <TabsTrigger value="users" count={usersResult?.data?.usersCount}>
                <LockIcon size={14} className="me-1" weight="bold" />
                {translate('Users')}
              </TabsTrigger>
              <TabsTrigger
                className="me-4"
                value="admin"
                count={query?.trim() ? adminResults.length : undefined}
              >
                <LockIcon size={14} className="me-1" weight="bold" />
                {translate('Administration')}
              </TabsTrigger>
            </>
          )}
        </TabsList>
        <div className="tab-content overflow-auto min-h-[200px]">
          <TabsContent value="all">
            <AllResultsTabContent
              result={result}
              callResult={callResult}
              layout={layout}
              adminResults={adminResults}
              isStaffOrSupportUser={isStaffOrSupportUser}
              clearSearch={clearSearch}
              recentSearchItems={recentSearchItems}
              addRecentSearch={addRecentSearch}
              clearRecentSearches={clearRecentSearches}
              favPages={favPages}
              addCurrentPageFavorite={addCurrentPageFavorite}
              isCurrentPageFavorite={isCurrentPageFavorite}
              isFavorite={isFavorite}
              addFavoritePage={addFavoritePage}
              removeFavorite={removeFavorite}
              close={close}
            />
          </TabsContent>
          {layout.groups.map((group) => (
            <TabsContent key={group} value={group}>
              {groupContent(group)}
            </TabsContent>
          ))}
          {isStaffOrSupportUser && (
            <>
              <TabsContent value="users">
                <UsersTabContent
                  usersResult={usersResult}
                  clearSearch={clearSearch}
                  addRecentSearch={addRecentSearch}
                  close={close}
                />
              </TabsContent>
              <TabsContent value="admin">
                <AdminTabContent
                  adminResults={adminResults}
                  query={query}
                  clearSearch={clearSearch}
                  isFavorite={isFavorite}
                  addFavoritePage={addFavoritePage}
                  removeFavorite={removeFavorite}
                  addRecentSearch={addRecentSearch}
                  close={close}
                />
              </TabsContent>
            </>
          )}
        </div>
      </Tabs>
    </div>
  );
};
