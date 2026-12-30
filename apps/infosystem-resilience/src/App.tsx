import {
  CursorClickIcon,
  GearSixIcon,
  LifebuoyIcon,
  PowerIcon,
  ShieldCheckIcon,
  TreeStructureIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { ReactNode, useEffect, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { LoadingErred } from 'waldur-infosystem';
import { InfosystemEnvironment } from 'waldur-js-client';
import { Page, PageHeader, QueryState, ScopeSwitcher } from 'waldur-layout';
import { appIcon, AppShell } from 'waldur-shell';
import {
  LinkProvider,
  LoadingSpinner,
  NoResult,
  SidebarMenuLinkItem,
  SidebarNavItem,
  SidebarSection,
  WaldurLogo,
} from 'waldur-ui';

import { AnalysisHowItWorks } from './analysis/AnalysisTab';
import { ResiliencePage } from './analysis/ResiliencePage';
import { DrPage } from './dr/DrPage';
import { DrSettingsPage } from './dr/settings/DrSettingsPage';
import { environmentUrl, portal, renderLink } from './links';
import { useSelectedOrganization } from './organizations';
import {
  drHref,
  homeHref,
  navigate,
  onLinkClick,
  resilienceHref,
  settingsHref,
  useRoute,
} from './router';
import {
  isDisasterRecoveryVisible,
  isInfosystemsVisible,
  isResilienceVisible,
  loadSession,
  useCurrentInfosystem,
  useCustomerName,
  useUserFeatures,
} from './session';

const NotAvailable = ({ what }: { what: string }) => (
  <NoResult
    icon={<PowerIcon weight="bold" size={24} />}
    title={translate('{what} is not available', { what })}
    message={translate('It is turned off in this deployment.')}
    noAction
  />
);

/** An environment's page: its name, a way back to the portal, the page. */
const EnvironmentPage = ({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: (infosystem: InfosystemEnvironment) => ReactNode;
  children: ReactNode;
}) => {
  const environment = useCurrentInfosystem();
  if (environment.isLoading) return <LoadingSpinner />;
  if (!environment.data) {
    return <LoadingErred loadData={environment.refetch} />;
  }
  const infosystem = environment.data;
  return (
    <Page>
      <PageHeader
        breadcrumbs={[
          {
            key: 'infosystem',
            text: infosystem.infosystem_name,
            to: portal.page(`/infosystems/${infosystem.infosystem}/`),
          },
          {
            key: 'environment',
            text: infosystem.name,
            to: environmentUrl(infosystem.uuid),
          },
          { key: 'page', text: title, active: true },
        ]}
        title={title}
        actions={actions?.(infosystem)}
      />
      {children}
    </Page>
  );
};

const SettingsPage = ({ customerUuid }: { customerUuid: string }) => {
  const name = useCustomerName(customerUuid);
  return (
    <Page>
      <PageHeader
        context={name.data}
        title={translate('Disaster recovery settings')}
        description={translate(
          'Where packages are stored and where restores land, shared by the DR policies of the organization’s infosystems.',
        )}
      />
      <DrSettingsPage />
    </Page>
  );
};

/**
 * An organization's start page: what to open, now that its infosystems are
 * listed in the sidebar, or that it has none.
 */
const OrganizationHome = () => {
  const organization = useSelectedOrganization();
  if (organization.query.isLoading) return <LoadingSpinner />;
  if (organization.query.isError) {
    return <LoadingErred loadData={organization.query.refetch} />;
  }
  if (!organization.infosystems.length) {
    return (
      <NoResult
        icon={<TreeStructureIcon weight="bold" size={24} />}
        title={translate('No infosystems')}
        message={translate(
          'Resilience and disaster recovery are per environment of an infosystem. Create one in the portal first.',
        )}
        actions={
          <a href={portal.page('/infosystems/')} className="hover:underline">
            {translate('Infosystems')}
          </a>
        }
      />
    );
  }
  return (
    <NoResult
      icon={<CursorClickIcon weight="bold" size={24} />}
      title={translate('Choose an environment')}
      message={translate(
        'Open an environment from the list on the left to see its resilience and disaster recovery.',
      )}
      noAction
    />
  );
};

const Content = () => {
  const route = useRoute();
  switch (route.page) {
    case 'resilience':
      return isResilienceVisible() ? (
        <EnvironmentPage
          title={translate('Resilience')}
          actions={(infosystem) => (
            <AnalysisHowItWorks infosystem={infosystem} />
          )}
        >
          <ResiliencePage />
        </EnvironmentPage>
      ) : (
        <NotAvailable what={translate('Resilience')} />
      );
    case 'dr':
      return isDisasterRecoveryVisible() ? (
        <EnvironmentPage title={translate('Disaster recovery')}>
          <DrPage />
        </EnvironmentPage>
      ) : (
        <NotAvailable what={translate('Disaster recovery')} />
      );
    case 'settings':
      return isDisasterRecoveryVisible() ? (
        <SettingsPage customerUuid={route.customerUuid} />
      ) : (
        <NotAvailable what={translate('Disaster recovery')} />
      );
    default:
      return isInfosystemsVisible() ? (
        <OrganizationHome />
      ) : (
        <NotAvailable what={translate('Infosystems')} />
      );
  }
};

/** The feature flags and the server's roles, before any page renders. */
const useSession = () =>
  useQuery({
    queryKey: ['infosystem-resilience', 'session'],
    queryFn: loadSession,
    staleTime: Infinity,
  });

const SessionGate = ({ children }: { children: ReactNode }) => {
  useUserFeatures();
  const session = useSession();
  return (
    <QueryState
      query={session}
      errorTitle={translate('Could not load the portal settings')}
      placement="fill"
    >
      {children}
    </QueryState>
  );
};

/**
 * A sidebar row that is a link: an href the app's router opens, or a new
 * tab on a modified click.
 */
const linkTo = (href: string) => (content) => (
  <a href={href} onClick={onLinkClick(href)}>
    {content}
  </a>
);

/**
 * The organization's infosystems, each with its environments; the open
 * environment shows its two pages under it. DR settings close the list.
 */
const InfosystemsSidebar = () => {
  useUserFeatures();
  const route = useRoute();
  const organization = useSelectedOrganization();
  // The environment last opened stays expanded on the organization's own
  // pages (DR settings, the start page), so leaving it for them does not
  // fold the sidebar away under the user.
  const [lastEnvironment, setLastEnvironment] = useState(route.environmentUuid);
  useEffect(() => {
    if (route.environmentUuid) setLastEnvironment(route.environmentUuid);
  }, [route.environmentUuid]);
  const expanded = route.environmentUuid ?? lastEnvironment;
  // The sidebar is outside the session gate: which pages exist is known
  // once the feature flags are.
  const session = useSession();
  if (!session.data) return null;
  return (
    <>
      {organization.infosystems.map((infosystem) => (
        <SidebarSection key={infosystem.uuid} label={infosystem.name}>
          {infosystem.environments.map((environment) => {
            const open = environment.uuid === expanded;
            const current = environment.uuid === route.environmentUuid;
            return (
              <div key={environment.uuid}>
                <SidebarNavItem
                  icon={<TreeStructureIcon size={20} weight="bold" />}
                  label={environment.name}
                  onClick={() =>
                    navigate(
                      isDisasterRecoveryVisible() || !isResilienceVisible()
                        ? drHref(environment.uuid)
                        : resilienceHref(environment.uuid),
                    )
                  }
                />
                {open && (
                  <>
                    {isResilienceVisible() && (
                      <SidebarMenuLinkItem
                        child
                        icon={<ShieldCheckIcon size={16} weight="bold" />}
                        title={translate('Resilience')}
                        active={current && route.page === 'resilience'}
                        renderLink={linkTo(resilienceHref(environment.uuid))}
                      />
                    )}
                    {isDisasterRecoveryVisible() && (
                      <SidebarMenuLinkItem
                        child
                        icon={<LifebuoyIcon size={16} weight="bold" />}
                        title={translate('Disaster recovery')}
                        active={current && route.page === 'dr'}
                        renderLink={linkTo(drHref(environment.uuid))}
                      />
                    )}
                  </>
                )}
              </div>
            );
          })}
        </SidebarSection>
      ))}
      {organization.id && isDisasterRecoveryVisible() && (
        <SidebarSection>
          <SidebarNavItem
            icon={<GearSixIcon size={20} weight="bold" />}
            label={translate('DR settings')}
            active={route.page === 'settings'}
            onClick={() => navigate(settingsHref(organization.id))}
          />
        </SidebarSection>
      )}
    </>
  );
};

const OrganizationSwitcher = () => {
  const organization = useSelectedOrganization();
  return (
    <ScopeSwitcher
      label={translate('Organizations')}
      scopes={organization.scopes}
      selectedId={organization.id}
      onSelect={(uuid) => navigate(homeHref(uuid))}
    />
  );
};

export const App = () => (
  <LinkProvider renderLink={renderLink}>
    <AppShell
      appName="infosystem-resilience"
      app={{
        icon: appIcon('lifebuoy'),
        title: translate('Resilience and DR'),
        description: translate(
          'Availability analysis and disaster recovery of infosystem environments.',
        ),
      }}
      logoutHref={portal.logout()}
      logo={<WaldurLogo />}
      sidebarContent={<InfosystemsSidebar />}
      orgSwitcher={<OrganizationSwitcher />}
    >
      <SessionGate>
        <Content />
      </SessionGate>
    </AppShell>
  </LinkProvider>
);
