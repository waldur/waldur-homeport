import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  AlertItem,
  AppLink,
  BaseButton,
  IBreadcrumbItem,
  TabNav,
  TextLink,
} from 'waldur-ui';

import { pageHref } from './router';

/** The app's root crumb, which every trail starts with. */
export const callsCrumb = (): IBreadcrumbItem => ({
  key: 'calls',
  text: translate('Calls'),
  to: pageHref('inbox'),
});

/**
 * Links are waldur-ui's TextLink, drawn by the LinkProvider in App.tsx: an
 * href of one of this app's pages navigates client-side, any other (the
 * portal's) is a plain link that leaves the app.
 */
export const InternalLink = ({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) => <TextLink to={href}>{children}</TextLink>;

/** A link into the main portal; plain text when there is nowhere to go. */
export const PortalLink = ({
  href,
  children,
}: {
  href: string | null;
  children: ReactNode;
}) => (href ? <TextLink to={href}>{children}</TextLink> : <>{children}</>);

/**
 * On the pages that open without a provider (Inbox, Team work): the user's
 * providers could not be loaded, so what follows is not narrowed to one.
 */
export const ProvidersFailedAlert = ({ onRetry }: { onRetry: () => void }) => (
  <AlertItem
    type="floating"
    variant="warning"
    title={translate('Could not load your service providers')}
    body={translate(
      'What you see is not narrowed to a provider, and provider work may be missing.',
    )}
    actions={
      <BaseButton
        variant="text-primary"
        size="sm"
        label={translate('Try again')}
        onClick={onRetry}
      />
    }
  />
);

/**
 * A list's states or views as tabs in its table card, the portal's table
 * tabs (TableNav): each tab is a link, so the choice is in the URL. A
 * segmented control is only for a two- or three-way view switch.
 */
export const TableTabs = ({
  tabs,
  active,
}: {
  tabs: { key: string; title: string; href: string }[];
  active: string;
}) => (
  <TabNav
    items={tabs.map((tab) => ({
      key: tab.key,
      title: tab.title,
      link: <AppLink to={tab.href}>{tab.title}</AppLink>,
      active: tab.key === active,
    }))}
  />
);
