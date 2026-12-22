import { createPortalLinks } from 'waldur-shell';

export const portal = createPortalLinks('call-designer');

/** The call's Manage page in the portal: its overview, where the portal's
 * own call breadcrumb leads. */
export const callManageUrl = (callUuid: string) =>
  portal.page(`/call/${callUuid}/manage/`);

/** A tab of the call's settings in the portal, by its `?tab=` key. */
export const callSettingsUrl = (callUuid: string, tab: string) =>
  portal.page(`/call/${callUuid}/edit/?tab=${tab}`);

/** A tab of the call's Validation page in the portal: `notifications` holds
 * the rules of the mail each step sends. */
export const callValidationUrl = (callUuid: string, tab: string) =>
  portal.page(`/call/${callUuid}/validation/?tab=${tab}`);

/** A tab of the call's Manage page in the portal, by its `?tab=` key. */
export const callManageTabUrl = (callUuid: string, tab: string) =>
  portal.page(`/call/${callUuid}/manage/?tab=${tab}`);
