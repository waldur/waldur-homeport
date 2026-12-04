import { useCurrentStateAndParams } from '@uirouter/react';
import { FC, useEffect } from 'react';

import { LoadingSpinner } from '@/core/LoadingSpinner';

/**
 * Where the infosystem micro-apps live: under the portal's own base, as
 * nginx serves every apps/* member (docs/micro-apps.md), so the URL follows
 * a relocated deployment too.
 */
const appUrl = (app: string, path = '') =>
  `${import.meta.env.BASE_URL}${app}/${path}`;

const withQuery = (path: string, query: Record<string, unknown>) => {
  const search = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value) search.set(key, String(value));
  });
  const text = search.toString();
  return `${path}${text ? `?${text}` : ''}`;
};

/** The price calculator, for an organization and template if given. */
export const costsCalculatorUrl = (
  query: { template?: string; customer?: string } = {},
) => appUrl('infosystem-costs', withQuery('', query));

/** An environment's plan, or its wizard at a step. */
export const costsPlanUrl = (environmentUuid: string, wizardStep?: string) =>
  appUrl(
    'infosystem-costs',
    wizardStep === undefined
      ? `environments/${environmentUuid}/plan/`
      : withQuery(`environments/${environmentUuid}/plan/new/`, {
          step: wizardStep,
        }),
  );

/** An environment's resilience page. */
export const resilienceUrl = (environmentUuid: string) =>
  appUrl(
    'infosystem-resilience',
    `environments/${environmentUuid}/resilience/`,
  );

/** An environment's disaster recovery, at a tab or an operation. */
export const drUrl = (
  environmentUuid: string,
  query: { tab?: string; steps_tab?: string; operation?: string } = {},
) =>
  appUrl(
    'infosystem-resilience',
    withQuery(`environments/${environmentUuid}/dr/`, query),
  );

/** An organization's disaster recovery settings. */
export const drSettingsUrl = (customerUuid: string) =>
  appUrl('infosystem-resilience', `org/${customerUuid}/settings/`);

/**
 * A portal page that moved into a micro-app: the state stays, so its tab,
 * its links and its permission checks keep working, and entering it goes
 * on to the app with the same parameters.
 */
const MicroAppRedirect: FC<{ url: (params) => string }> = ({ url }) => {
  const { params } = useCurrentStateAndParams();
  const target = url(params);
  useEffect(() => {
    window.location.replace(target);
  }, [target]);
  return <LoadingSpinner />;
};

export const CalculatorRedirect: FC = () => (
  <MicroAppRedirect
    url={(params) =>
      costsCalculatorUrl({
        template: params.template,
        customer: params.customer,
      })
    }
  />
);

export const PlanRedirect: FC = () => (
  <MicroAppRedirect url={(params) => costsPlanUrl(params.infosystem_uuid)} />
);

export const PlanWizardRedirect: FC = () => (
  <MicroAppRedirect
    url={(params) => costsPlanUrl(params.infosystem_uuid, params.step || '')}
  />
);

export const ResilienceRedirect: FC = () => (
  <MicroAppRedirect url={(params) => resilienceUrl(params.infosystem_uuid)} />
);

export const DrRedirect: FC = () => (
  <MicroAppRedirect
    url={(params) =>
      drUrl(params.infosystem_uuid, {
        tab: params.tab,
        steps_tab: params.steps_tab,
        operation: params.operation,
      })
    }
  />
);

export const DrSettingsRedirect: FC = () => (
  <MicroAppRedirect url={(params) => drSettingsUrl(params.uuid)} />
);
