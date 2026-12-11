import { createPortalLinks } from 'waldur-shell';

export const portal = createPortalLinks('call-forms');

/** Where the portal picks a call's form: General configuration › Compliance. */
export const callFormPickerUrl = (callUuid: string) =>
  portal.page(
    `/call/${callUuid}/edit/?tab=general-config&config_tab=compliance`,
  );
