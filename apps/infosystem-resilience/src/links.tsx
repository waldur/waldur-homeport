import { FC, ReactNode } from 'react';
import { createPortalLinks } from 'waldur-shell';
import { AppLink, cn } from 'waldur-ui';

import { drHref, renderAppLink, resilienceHref, settingsHref } from './router';

/** The portal's pages, for what this app leaves to it. */
export const portal = createPortalLinks('infosystem-resilience');

const portalPageUrl = portal.page;

export const environmentUrl = (environmentUuid: string) =>
  portalPageUrl(`/infosystem-environments/${environmentUuid}/`);

/**
 * Where a portal state name leads from here: the DR and resilience pages
 * are this app's, everything else is the portal's. The pages moved here
 * still name their links by those states, as waldur-infosystem's do.
 */
const stateHref = (state: string, params: Record<string, any> = {}) => {
  const env = params.infosystem_uuid;
  switch (state) {
    case 'infosystem.dr':
      return drHref(env, {
        tab: params.tab,
        steps_tab: params.steps_tab,
        operation: params.operation,
      });
    case 'infosystem.resilience':
      return resilienceHref(env);
    case 'organization-disaster-recovery':
      return settingsHref(params.uuid);
    case 'infosystem.dashboard':
      return environmentUrl(env);
    case 'infosystem.topology':
      return portalPageUrl(`/infosystem-environments/${env}/topology/`);
    case 'infosystem.manage':
      return portalPageUrl(
        `/infosystem-environments/${env}/manage/${params.tab ? `?tab=${encodeURIComponent(params.tab)}` : ''}`,
      );
    case 'marketplace-offering-update':
      return portalPageUrl(
        `/providers/${params.uuid}/offering-update/${params.offering_uuid}/${params.tab ? `?tab=${encodeURIComponent(params.tab)}` : ''}`,
      );
    default:
      return null;
  }
};

/** waldur-ui's LinkProvider renderer: state names as above, else an href. */
export const renderLink = (to: string, params?: object) =>
  renderAppLink(stateHref(to, params as Record<string, any>) ?? to);

/** The portal's Link, for the pages moved here: a state and its params. */
export const Link: FC<{
  state: string;
  params?: object;
  label?: ReactNode;
  children?: ReactNode;
  className?: string;
  onClick?: () => void;
  role?: string;
}> = ({ state, params, label, children, className, onClick }) => {
  const content = label ?? children;
  const link = (
    <AppLink
      to={state}
      params={params}
      className={cn(
        typeof content === 'string' &&
          'bg-transparent text-brand-secondary hover:underline',
        className,
      )}
    >
      {content}
    </AppLink>
  );
  // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
  return onClick ? <span onClick={onClick}>{link}</span> : link;
};
