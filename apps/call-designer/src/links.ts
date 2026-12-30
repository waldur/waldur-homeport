import { MailTarget } from 'waldur-proposals';
import { createPortalLinks } from 'waldur-shell';

export const portal = createPortalLinks('call-designer');

/** The call's Manage page in the portal: its overview, where the portal's
 * own call breadcrumb leads. */
export const callManageUrl = (callUuid: string) =>
  portal.page(`/call/${callUuid}/manage/`);

/** A tab of the call's settings in the portal, by its `?tab=` key. */
export const callSettingsUrl = (callUuid: string, tab: string) =>
  portal.page(`/call/${callUuid}/edit/?tab=${tab}`);

/** A tab of the call's Manage page in the portal, by its `?tab=` key. */
export const callManageTabUrl = (callUuid: string, tab: string) =>
  portal.page(`/call/${callUuid}/manage/?tab=${tab}`);

/** One round of the call in the portal: its row on the Rounds tab, open on
 * its Steps panel, where its own dates are set and its schedule applied. */
export const roundStepsUrl = (callUuid: string, roundUuid: string) =>
  portal.page(
    `/call/${callUuid}/edit/?tab=rounds&round=${roundUuid}&round_tab=steps`,
  );

/** The working calendar of the organization that manages the call. */
export const workingCalendarUrl = (customerUuid: string) =>
  portal.page(`/call-management/${customerUuid}/working-calendar/`);

/** Where the portal words a mail: a step's, for the step or the whole call, or
 * one sent without a rule. */
export const mailWordingUrl = (callUuid: string, mail: MailTarget) => {
  const params = new URLSearchParams();
  for (const [name, value] of [
    ['step', mail.step],
    ['step_name', mail.stepName],
    ['trigger', mail.trigger],
    ['recipient', mail.recipient],
    ['days_before', mail.daysBefore],
    ['mail_type', mail.mailType],
    ['variant', mail.variant],
    ['event', mail.event],
  ] as const) {
    if (value != null && value !== '') {
      params.set(name, String(value));
    }
  }
  return portal.page(`/call/${callUuid}/mail/?${params}`);
};
