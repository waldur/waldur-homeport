import { portalUrl } from 'waldur-shell';

/** A page of the main portal, for what this app leaves to it. */
export const portalPageUrl = (path: string) => portalUrl('ai-inference', path);

/** A marketplace resource's full details page: every action and the history. */
export const portalResourceUrl = (resourceUuid: string) =>
  portalPageUrl(`/resource-details/${resourceUuid}/`);
