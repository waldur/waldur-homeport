import { createPortalLinks } from 'waldur-shell';

/** The portal's pages, for what this app leaves to it. */
export const portal = createPortalLinks('infosystem-costs');

/** An infosystem environment's dashboard in the portal. */
export const environmentUrl = (environmentUuid: string) =>
  portal.page(`/infosystem-environments/${environmentUuid}/`);
