import { portalUrl } from 'waldur-shell';

/** A page of the portal, for what this app leaves to it. */
export const portalPageUrl = (path: string) =>
  portalUrl('infosystem-costs', path);

/** An infosystem environment's dashboard in the portal. */
export const environmentUrl = (environmentUuid: string) =>
  portalPageUrl(`/infosystem-environments/${environmentUuid}/`);

/** A resource's page in the portal. */
export const resourceUrl = (resourceUuid: string) =>
  portalPageUrl(`/resource-details/${resourceUuid}/`);
