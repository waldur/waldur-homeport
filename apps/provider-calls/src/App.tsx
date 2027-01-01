import {
  ChartBarIcon,
  CheckSquareOffsetIcon,
  EnvelopeSimpleIcon,
  FileTextIcon,
  HardDrivesIcon,
  PackageIcon,
  TrayIcon,
  UsersThreeIcon,
} from '@phosphor-icons/react';
import { ReactElement, useEffect, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { QueryState, ScopeSwitcher } from 'waldur-layout';
import { useRoleNames } from 'waldur-proposals';
import { appIcon, AppShell } from 'waldur-shell';
import {
  LinkProvider,
  NoResult,
  SidebarNavItem,
  IBreadcrumbItem,
  SidebarSection,
  useBreadcrumbs,
} from 'waldur-ui';

import { appCrumb, appTitle, PAGE_TITLES } from './components';
import {
  portal,
  providerOfferingRequestsUrl,
  providerOrdersUrl,
} from './links';
import { AllocationsPage } from './pages/AllocationsPage';
import { AwardsPage } from './pages/AwardsPage';
import { DemandPage } from './pages/DemandPage';
import { InboxPage } from './pages/InboxPage';
import { OfferingsPage } from './pages/OfferingsPage';
import { ProposalPage } from './pages/ProposalPage';
import { ProposalsPage } from './pages/ProposalsPage';
import { RequestsPage } from './pages/RequestsPage';
import { TeamWorkPage } from './pages/TeamWorkPage';
import { useGrants } from './permissions';
import { Provider, readsOnly, useProviders } from './providers';
import {
  useAwardOrders,
  useRequestedOfferings,
  useTaskSummary,
  useTeamSlots,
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
  offerings: OfferingsPage,
  team: TeamWorkPage,
  proposals: ProposalsPage,
  awards: AwardsPage,
  allocations: AllocationsPage,
  demand: DemandPage,
};

/** A list page's trail: the app › the page. A detail page sets its own. */
const PageBreadcrumbs = ({ page }: { page: PageKey }) => {
  const items = useMemo<IBreadcrumbItem[]>(
    () => [appCrumb(), { key: page, text: PAGE_TITLES[page](), active: true }],
    [page],
  );
  useBreadcrumbs(items);
  return null;
};

export const App = () => {
  useRoleNames();
  const route = useRoute();
  const grants = useGrants();
  const providers = useProviders();
  const list = providers.data ?? [];
  const selectedUuid = route.params.get('provider');
  // The user's own team, else the first provider, until the user picks one:
  // slots and requests carry no provider of their own, so a link into the
  // portal needs one selected.
  const provider =
    list.find((item) => item.uuid === selectedUuid) ??
    list.find((item) => item.isTeam) ??
    list[0] ??
    undefined;

  // Keep the selection in the URL, so a link to the page shows the same data.
  useEffect(() => {
    if (provider && provider.uuid !== selectedUuid) {
      replace(withParam('provider', provider.uuid));
    }
  }, [provider, selectedUuid]);

  const summary = useTaskSummary(provider?.uuid);
  const waiting = useRequestedOfferings(provider?.uuid, ['requested']);
  const awardsWaiting = useAwardOrders(provider?.uuid, ['pending-provider']);
  // The same list the Technical assessments page shows, so the two agree.
  const teamSlots = useTeamSlots(provider?.uuid);

  const navItem = (page: PageKey, icon: ReactElement, count?: number) => {
    const href = pageHref(page);
    return (
      <SidebarNavItem
        icon={icon}
        label={PAGE_TITLES[page]()}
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
          title: appTitle(),
          description: translate(
            "Call invitations, your team's technical assessments, awards and demand.",
          ),
        }}
        logoutHref={portal.logout()}
        sidebarContent={
          <>
            <SidebarSection>
              {navItem(
                'inbox',
                <TrayIcon size={20} weight="bold" />,
                summary.data?.total,
              )}
            </SidebarSection>
            {/* By what the work is about: the calls an offering takes part
                in, the proposals that ask for it, and what awards deliver. */}
            <SidebarSection label={translate('CALLS')}>
              {navItem(
                'requests',
                <EnvelopeSimpleIcon size={20} weight="bold" />,
                // Without a provider the lists are everything the user can
                // see, not work waiting for them: no count.
                provider ? waiting.data?.length : undefined,
              )}
              {navItem('offerings', <PackageIcon size={20} weight="bold" />)}
            </SidebarSection>
            <SidebarSection label={translate('PROPOSALS')}>
              {navItem('proposals', <FileTextIcon size={20} weight="bold" />)}
              {navItem(
                'team',
                <UsersThreeIcon size={20} weight="bold" />,
                // The team's open assessments. Without a provider the slots
                // are every one the user can see: no count, as above.
                provider ? teamSlots.data?.length : undefined,
              )}
              {navItem('demand', <ChartBarIcon size={20} weight="bold" />)}
            </SidebarSection>
            <SidebarSection label={translate('AWARDS')}>
              {navItem(
                'awards',
                <CheckSquareOffsetIcon size={20} weight="bold" />,
                provider ? awardsWaiting.data?.length : undefined,
              )}
              {navItem(
                'allocations',
                <HardDrivesIcon size={20} weight="bold" />,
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
            label={translate('Service providers')}
            caption={
              readsOnly(grants.data, provider)
                ? translate('Service provider · read-only')
                : translate('Service provider')
            }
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
          // Inbox and Technical assessments need no provider: they still open when the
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
              icon={<UsersThreeIcon weight="bold" size={24} />}
              title={translate('You are not on a provider team')}
              message={translate(
                'This page is for those who answer call invitations for a service provider. Assessments handed to you are in your Inbox.',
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
