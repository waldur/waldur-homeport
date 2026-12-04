import {
  GearSixIcon,
  LifebuoyIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { LoadingErred } from 'waldur-infosystem';
import { Page, PageHeader } from 'waldur-layout';
import { appIcon, AppShell } from 'waldur-shell';
import {
  LinkProvider,
  LoadingSpinner,
  NoResult,
  SidebarNavItem,
  SidebarSection,
  WaldurLogo,
} from 'waldur-ui';

import { ResiliencePage } from './analysis/ResiliencePage';
import { DrPage } from './dr/DrPage';
import { DrSettingsPage } from './dr/settings/DrSettingsPage';
import { environmentUrl, portalPageUrl, renderLink } from './links';
import {
  drHref,
  navigate,
  resilienceHref,
  settingsHref,
  useRoute,
} from './router';
import {
  isDisasterRecoveryVisible,
  isResilienceVisible,
  loadSession,
  useCurrentInfosystem,
  useCustomerName,
} from './session';

const NotAvailable = ({ what }: { what: string }) => (
  <NoResult
    title={translate('{what} is not available', { what })}
    message={translate('It is turned off in this deployment.')}
    noAction
  />
);

/** An environment's page: its name, a way back to the portal, the page. */
const EnvironmentPage = ({
  title,
  children,
}: {
  title: string;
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
        context={
          <a href={environmentUrl(infosystem.uuid)} className="hover:underline">
            {[infosystem.infosystem_name, infosystem.name]
              .filter(Boolean)
              .join(' › ')}
          </a>
        }
        title={title}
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

const Content = () => {
  const route = useRoute();
  switch (route.page) {
    case 'resilience':
      return isResilienceVisible() ? (
        <EnvironmentPage title={translate('Resilience')}>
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
      return (
        <NoResult
          title={translate('Open an environment')}
          message={translate(
            'Resilience and disaster recovery are per environment: open one from its page in the portal.',
          )}
          actions={
            <a
              href={portalPageUrl('/infosystems/')}
              className="hover:underline"
            >
              {translate('Infosystems')}
            </a>
          }
        />
      );
  }
};

/** The feature flags and the server's roles, before any page renders. */
const SessionGate = ({ children }: { children: ReactNode }) => {
  const session = useQuery({
    queryKey: ['infosystem-resilience', 'session'],
    queryFn: loadSession,
    staleTime: Infinity,
  });
  if (session.isLoading) return <LoadingSpinner />;
  if (session.isError) return <LoadingErred loadData={session.refetch} />;
  return <>{children}</>;
};

const Sidebar = () => {
  const route = useRoute();
  const environment = useCurrentInfosystem();
  const customer = environment.data?.customer ?? route.customerUuid;
  return (
    <SidebarSection>
      {route.environmentUuid && (
        <>
          <SidebarNavItem
            icon={<ShieldCheckIcon size={20} weight="bold" />}
            label={translate('Resilience')}
            active={route.page === 'resilience'}
            onClick={() => navigate(resilienceHref(route.environmentUuid))}
          />
          <SidebarNavItem
            icon={<LifebuoyIcon size={20} weight="bold" />}
            label={translate('Disaster recovery')}
            active={route.page === 'dr'}
            onClick={() => navigate(drHref(route.environmentUuid))}
          />
        </>
      )}
      {customer && (
        <SidebarNavItem
          icon={<GearSixIcon size={20} weight="bold" />}
          label={translate('DR settings')}
          active={route.page === 'settings'}
          onClick={() => navigate(settingsHref(customer))}
        />
      )}
    </SidebarSection>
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
      logoutHref={portalPageUrl('/logout/')}
      logo={<WaldurLogo />}
      sidebarContent={<Sidebar />}
    >
      <SessionGate>
        <Content />
      </SessionGate>
    </AppShell>
  </LinkProvider>
);
