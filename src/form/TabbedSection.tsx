import React, { FC, ReactNode, useEffect, useMemo, useState } from 'react';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PropertyList,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from 'waldur-ui';

import { translate } from '@/i18n';
import { NoResult } from '@/navigation/header/search/NoResult';
import { useUrlTab } from '@/navigation/useUrlTab';
import { TableQuery } from '@/table/TableQuery';

interface TabProps {
  title: ReactNode;
  children: ReactNode;
  id: string;
  /** Render the tab's content as is, not as rows of a `PropertyList` — for a
   * tab holding a panel of its own rather than label/value rows. */
  plain?: boolean;
  /** A count badge after the title, as tabs show it elsewhere. */
  count?: number;
}

const TabbedSectionTab: FC<TabProps> = () => null;

interface TabbedSectionProps {
  title?: ReactNode;
  actions?: ReactNode;
  enableSearch?: boolean;
  hideActions?: boolean;
  children: ReactNode;
  // URL query param used to persist the active tab. Must be declared as a
  // dynamic param on the enclosing route, otherwise UI-Router drops it and the
  // active tab silently resets to the first tab on any re-render (e.g. after a
  // field save refetch). Defaults to 'section' to match the settings routes.
  syncKey?: string;
}

export const TabbedSection: FC<TabbedSectionProps> & { Tab: FC<TabProps> } = ({
  title,
  actions,
  enableSearch,
  hideActions,
  children,
  syncKey = 'section',
}) => {
  const [query, setQuery] = useState('');

  // 1. Extract tabs from children
  const tabs = useMemo(() => {
    return React.Children.toArray(children).filter(
      React.isValidElement,
    ) as React.ReactElement<TabProps>[];
  }, [children]);

  // Use the url sync
  // useUrlTab takes an array of { key: string, title: string }.
  const tabDefs = useMemo(
    () => tabs.map((tab) => ({ key: tab.props.id, title: tab.props.title })),
    [tabs],
  );

  const { activeKey, handleSelect } = useUrlTab(tabDefs, syncKey);

  // 2. Filter fields
  const processedTabs = useMemo(() => {
    return tabs.map((tab) => {
      let fields = React.Children.toArray(tab.props.children);

      if (enableSearch && query) {
        const lowerQuery = query.toLowerCase();
        fields = fields.filter((field) => {
          if (!React.isValidElement(field)) return false;
          const label = String(field.props.label || '').toLowerCase();
          const desc = String(field.props.description || '').toLowerCase();
          return label.includes(lowerQuery) || desc.includes(lowerQuery);
        });
      }

      return {
        id: tab.props.id,
        title: tab.props.title,
        plain: tab.props.plain,
        declaredCount: tab.props.count,
        fields,
        count: fields.length,
      };
    });
  }, [tabs, query, enableSearch]);

  const hasQuery = query.trim().length > 0;

  // 3. Auto-jump logic
  useEffect(() => {
    if (!hasQuery) return;
    const currentTab = processedTabs.find((t) => t.id === activeKey);
    if ((currentTab?.count ?? 0) > 0) return;
    const next = processedTabs.find((t) => t.count > 0);
    if (next && next.id !== activeKey) {
      handleSelect(next.id);
    }
  }, [hasQuery, activeKey, processedTabs, handleSelect]);

  return (
    <Card bordered>
      {(title || actions) && (
        <CardHeader className="font-normal text-primary text-[length:inherit]">
          {title && <CardTitle size="lg">{title}</CardTitle>}
          {actions && (
            <div className="my-[0.5rem] flex grow items-center justify-end gap-2.5">
              {actions}
            </div>
          )}
        </CardHeader>
      )}
      <CardContent>
        <Tabs value={activeKey} onValueChange={handleSelect} mount="active">
          {enableSearch && (
            <div className="flex justify-end mb-2.5">
              <TableQuery query={query} setQuery={setQuery} />
            </div>
          )}
          <TabsList scrollable scrollClassName="mb-4">
            {processedTabs.map((tab) => {
              const disabled = hasQuery && tab.count === 0;
              return (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  disabled={disabled}
                  count={
                    enableSearch && hasQuery ? tab.count : tab.declaredCount
                  }
                  className={disabled ? 'text-quaternary' : undefined}
                >
                  {tab.title}
                </TabsTrigger>
              );
            })}
          </TabsList>
          {processedTabs.map((tab) => (
            <TabsContent key={tab.id} value={tab.id}>
              {tab.fields.length > 0 && tab.plain ? (
                tab.fields
              ) : tab.fields.length > 0 ? (
                <PropertyList hideActions={hideActions}>
                  {tab.fields}
                </PropertyList>
              ) : (
                <NoResult
                  title={translate('No results found')}
                  message={translate(
                    'No matching fields. Try a different search term.',
                  )}
                  callback={() => setQuery('')}
                  buttonTitle={translate('Clear search')}
                />
              )}
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
};

TabbedSection.Tab = TabbedSectionTab;
