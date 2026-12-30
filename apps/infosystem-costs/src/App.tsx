import {
  CalculatorIcon,
  ChartLineUpIcon,
  ListChecksIcon,
  PowerIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { LoadingErred, useInfosystem } from 'waldur-infosystem';
import { Page, PageHeader, QueryState } from 'waldur-layout';
import { appIcon, AppShell } from 'waldur-shell';
import {
  LinkProvider,
  LoadingSpinner,
  NoResult,
  SidebarNavItem,
  SidebarSection,
  WaldurLogo,
} from 'waldur-ui';

import { TemplateCalculator } from './calculator/TemplateCalculator';
import { CapacityForecast } from './forecast/CapacityForecast';
import { environmentUrl, portal } from './links';
import { SuggestionsView } from './plan/PlanPage';
import { PlanWizardView } from './plan/PlanWizard';
import { ScenarioProvider } from './plan/ScenarioContext';
import {
  calculatorHref,
  forecastHref,
  navigate,
  planHref,
  renderLink,
  useRoute,
} from './router';
import {
  isCostEstimationVisible,
  loadRuntime,
  useUserFeatures,
} from './runtime';

/** An environment's plan pages: its suggestions, or the wizard. */
const PlanPages = ({
  environmentUuid,
  wizard,
}: {
  environmentUuid: string;
  wizard: boolean;
}) => {
  const environment = useInfosystem(environmentUuid);
  if (environment.isLoading) {
    return <LoadingSpinner />;
  }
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
        title={wizard ? translate('Plan a change') : translate('Plan')}
      />
      {/* The plan survives a reload in the session, as it did in the portal. */}
      <ScenarioProvider infosystemUuid={infosystem.uuid}>
        {wizard ? (
          <PlanWizardView infosystem={infosystem} />
        ) : (
          <SuggestionsView infosystem={infosystem} />
        )}
      </ScenarioProvider>
    </Page>
  );
};

const Content = () => {
  const route = useRoute();
  if (route.page === 'forecast') {
    return (
      <Page>
        <PageHeader
          title={translate('Capacity forecast')}
          description={translate(
            'Size the environments and see what running them costs over the years.',
          )}
        />
        <CapacityForecast />
      </Page>
    );
  }
  if (route.page !== 'calculator' && route.environmentUuid) {
    return (
      <PlanPages
        environmentUuid={route.environmentUuid}
        wizard={route.page === 'plan-new'}
      />
    );
  }
  return (
    <Page>
      <TemplateCalculator />
    </Page>
  );
};

/** The deployment's currency and features, before any price is shown. */
const RuntimeGate = ({ children }: { children: ReactNode }) => {
  useUserFeatures();
  const runtime = useQuery({
    queryKey: ['infosystem-costs', 'runtime'],
    queryFn: loadRuntime,
    staleTime: Infinity,
  });
  return (
    <QueryState
      query={runtime}
      errorTitle={translate('Could not load the portal settings')}
      placement="fill"
    >
      {() =>
        isCostEstimationVisible() ? (
          children
        ) : (
          <NoResult
            icon={<PowerIcon weight="bold" size={24} />}
            title={translate('Costs and planning is not available')}
            message={translate(
              'Cost estimation for infosystems is turned off in this deployment, or prices are concealed.',
            )}
            noAction
          />
        )
      }
    </QueryState>
  );
};

export const App = () => {
  const route = useRoute();
  return (
    <LinkProvider renderLink={renderLink}>
      <AppShell
        appName="infosystem-costs"
        app={{
          icon: appIcon('calculator'),
          title: translate('Costs and planning'),
          description: translate(
            'Price infosystems from templates and plan changes to their environments.',
          ),
        }}
        logoutHref={portal.logout()}
        logo={<WaldurLogo />}
        sidebarContent={
          <SidebarSection>
            <SidebarNavItem
              icon={<CalculatorIcon size={20} weight="bold" />}
              label={translate('Price calculator')}
              active={route.page === 'calculator'}
              onClick={() => navigate(calculatorHref())}
            />
            <SidebarNavItem
              icon={<ChartLineUpIcon size={20} weight="bold" />}
              label={translate('Capacity forecast')}
              active={route.page === 'forecast'}
              onClick={() => navigate(forecastHref())}
            />
            {route.environmentUuid && (
              <SidebarNavItem
                icon={<ListChecksIcon size={20} weight="bold" />}
                label={translate('Plan')}
                active={route.page === 'plan' || route.page === 'plan-new'}
                onClick={() => navigate(planHref(route.environmentUuid))}
              />
            )}
          </SidebarSection>
        }
      >
        <RuntimeGate>
          <Content />
        </RuntimeGate>
      </AppShell>
    </LinkProvider>
  );
};
