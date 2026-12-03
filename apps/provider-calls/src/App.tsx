import {
  ChartBarIcon,
  CheckSquareOffsetIcon,
  EnvelopeSimpleIcon,
  FileTextIcon,
  TrayIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import { ReactElement, useEffect, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { QueryState, ScopeSwitcher } from 'waldur-layout';
import { appIcon, AppShell } from 'waldur-shell';
import {
  LinkProvider,
  NoResult,
  SidebarNavItem,
  IBreadcrumbItem,
  SidebarSection,
  useBreadcrumbs,
  WaldurLogo,
} from 'waldur-ui';

import { callsCrumb } from './components';
import {
  providerOfferingRequestsUrl,
  providerOrdersUrl,
  portalPageUrl,
} from './links';
import { AwardsPage } from './pages/AwardsPage';
import { DemandPage } from './pages/DemandPage';
import { InboxPage } from './pages/InboxPage';
import { ProposalPage } from './pages/ProposalPage';
import { ProposalsPage } from './pages/ProposalsPage';
import { RequestsPage } from './pages/RequestsPage';
import { TeamWorkPage } from './pages/TeamWorkPage';
import { Provider, useProviders } from './providers';
import {
  useAwardOrders,
  useRequestedOfferings,
  useTaskSummary,
} from './queries';
import {
  navigate,
  PageKey,
  pageHref,
  renderLink,
  replace,
  withParam,
  useRoute,
} from './router';

const PAGES: Record<
  PageKey,
  (props: {
    provider?: Provider;
    onProvidersRetry?: () => void;
  }) => ReactElement
> = {
  inbox: InboxPage,
  requests: RequestsPage,
  team: TeamWorkPage,
  proposals: ProposalsPage,
  awards: AwardsPage,
  demand: DemandPage,
};

const PAGE_TITLES: Record<PageKey, () => string> = {
  inbox: () => translate('Inbox'),
  requests: () => translate('Requests'),
  team: () => translate('Team work'),
  proposals: () => translate('Proposals'),
  awards: () => translate('Awards'),
  demand: () => translate('Demand'),
};

/** A list page's trail: Calls › the page. A detail page sets its own. */
const PageBreadcrumbs = ({ page }: { page: PageKey }) => {
  const items = useMemo<IBreadcrumbItem[]>(
    () => [
      callsCrumb(),
      { key: page, text: PAGE_TITLES[page](), active: true },
    ],
    [page],
  );
  useBreadcrumbs(items);
  return null;
};

export const App = () => {
  const route = useRoute();
  const providers = useProviders();
  const list = providers.data ?? [];
  const selectedUuid = route.params.get('provider');
  // The first provider until the user picks one: slots and requests carry no
  // provider of their own, so a link into the portal needs one selected.
  const provider =
    list.find((item) => item.uuid === selectedUuid) ?? list[0] ?? undefined;

  // Keep the selection in the URL, so a link to the page shows the same data.
  useEffect(() => {
    if (provider && provider.uuid !== selectedUuid) {
      replace(withParam('provider', provider.uuid));
    }
  }, [provider, selectedUuid]);

  const summary = useTaskSummary(provider?.uuid);
  const waiting = useRequestedOfferings(provider?.uuid, ['requested']);
  const awardsWaiting = useAwardOrders(provider?.uuid, ['pending-provider']);

  const navItem = (
    page: PageKey,
    label: string,
    icon: ReactElement,
    count?: number,
  ) => {
    const href = pageHref(page);
    return (
      <SidebarNavItem
        icon={icon}
        label={label}
        active={route.page === page}
        count={count || undefined}
        onClick={() => navigate(href)}
      />
    );
  };

  const Page = PAGES[route.page];
  const needsProvider = route.page !== 'inbox' && route.page !== 'team';

  return (
    <LinkProvider renderLink={renderLink}>
      <AppShell
        appName="provider-calls"
        app={{
          icon: appIcon('megaphone'),
          title: translate('Calls for providers'),
          description: translate(
            "Requests from calls, your team's assessments, awards and demand.",
          ),
        }}
        logoutHref={portalPageUrl('/logout/')}
        logo={<WaldurLogo />}
        sidebarContent={
          <>
            <SidebarSection>
              {navItem(
                'inbox',
                translate('Inbox'),
                <TrayIcon size={20} weight="bold" />,
                summary.data?.total,
              )}
            </SidebarSection>
            <SidebarSection label={translate('CALLS')}>
              {navItem(
                'requests',
                translate('Requests'),
                <EnvelopeSimpleIcon size={20} weight="bold" />,
                waiting.data?.length,
              )}
              {navItem(
                'team',
                translate('Team work'),
                <UsersThreeIcon size={20} weight="bold" />,
              )}
              {navItem(
                'proposals',
                translate('Proposals'),
                <FileTextIcon size={20} weight="bold" />,
              )}
              {navItem(
                'awards',
                translate('Awards'),
                <CheckSquareOffsetIcon size={20} weight="bold" />,
                awardsWaiting.data?.length,
              )}
              {navItem(
                'demand',
                translate('Demand'),
                <ChartBarIcon size={20} weight="bold" />,
              )}
            </SidebarSection>
            {provider ? (
              <SidebarSection label={translate('IN THE PORTAL')}>
                <SidebarNavItem
                  label={translate('All offering requests')}
                  href={providerOfferingRequestsUrl(provider.uuid)}
                />
                <SidebarNavItem
                  label={translate('All orders')}
                  href={providerOrdersUrl(provider.uuid)}
                />
              </SidebarSection>
            ) : null}
          </>
        }
        orgSwitcher={
          <ScopeSwitcher
            label={translate('Providers')}
            scopes={list.map((item) => ({ id: item.uuid, name: item.name }))}
            selectedId={provider?.uuid}
            onSelect={(uuid) =>
              navigate(pageHref(route.page, { provider: uuid }))
            }
          />
        }
      >
        {route.page === 'proposals' && route.id ? null : (
          <PageBreadcrumbs page={route.page} />
        )}
        <QueryState
          // Inbox and Team work need no provider: they still open when the
          // providers fail to load.
          query={{
            isLoading: providers.isLoading,
            isError: providers.isError && needsProvider,
            refetch: providers.refetch,
          }}
          placement="fill"
          errorTitle={translate('Could not load your service providers')}
          isEmpty={!provider && needsProvider}
          empty={
            <NoResult
              title={translate('You are not on a provider team')}
              message={translate(
                'This page is for the owners and offering managers of a service provider. Assessments handed to you are in your Inbox.',
              )}
              noAction
            />
          }
        >
          {() =>
            route.page === 'proposals' && route.id ? (
              <ProposalPage
                key={`${route.id}-${provider?.uuid ?? 'none'}`}
                proposalUuid={route.id}
                provider={provider}
              />
            ) : (
              <Page
                key={provider?.uuid ?? 'none'}
                provider={provider}
                onProvidersRetry={
                  providers.isError
                    ? () => {
                        providers.refetch();
                      }
                    : undefined
                }
              />
            )
          }
        </QueryState>
      </AppShell>
    </LinkProvider>
  );
};
