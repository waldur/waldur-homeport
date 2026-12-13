import { createPortalLinks } from 'waldur-shell';

export const portal = createPortalLinks('call-forms');

/** A tab of the call's settings in the portal, by its `?tab=` key. */
export const callSettingsUrl = (callUuid: string, tab: string) =>
  portal.page(`/call/${callUuid}/edit/?tab=${tab}`);

/** Where the portal sets a call's workflow steps, their forms included. */
export const callStepsSettingsUrl = (callUuid: string) =>
  callSettingsUrl(callUuid, 'steps-settings');

/** The portal's dry run of the call's whole workflow, application included. */
export const callDryRunUrl = (callUuid: string) =>
  portal.page(`/call/${callUuid}/validation/?tab=dry-run`);
