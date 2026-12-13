import { createPortalLinks } from 'waldur-shell';

export const portal = createPortalLinks('call-forms');

/** Where the portal picks a call's form: General configuration › Compliance. */
export const callFormPickerUrl = (callUuid: string) =>
  portal.page(
    `/call/${callUuid}/edit/?tab=general-config&config_tab=compliance`,
  );

/** A tab of the call's settings in the portal, by its `?tab=` key. */
export const callSettingsUrl = (callUuid: string, tab: string) =>
  portal.page(`/call/${callUuid}/edit/?tab=${tab}`);

/** Where the portal sets a call's workflow steps, their forms included. */
export const callStepsSettingsUrl = (callUuid: string) =>
  callSettingsUrl(callUuid, 'steps-settings');
