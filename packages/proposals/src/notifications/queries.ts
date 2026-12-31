import { useQuery } from '@tanstack/react-query';
import {
  CallNotificationMailType,
  CallNotificationSetting,
  callWorkflowStepNotificationRulesList,
  CallWorkflowStepNotificationRule,
  NotificationPreview,
  proposalProtectedCallsNotificationMailTypesList,
  proposalProtectedCallsNotificationPreviewRetrieve,
  proposalProtectedCallsNotificationSettingsList,
  rolesList,
} from 'waldur-js-client';

import { useCallProposalRoles } from '../roles/queries';

/** The queries here draw their own error: no error page in their place. */
const OWN_ERROR_STATE = { skipGlobalErrorRedirect: true } as const;

/** What a mail dialog shows: a rule's cell, or a mail type. */
export interface MailTarget {
  step?: string;
  stepName?: string;
  trigger?: string;
  recipient?: string;
  daysBefore?: number | null;
  /** The evaluator role the rule mails, by its key: a step may mail several
   * on the same event, each by a rule of its own. */
  proposalRole?: string | null;
  mailType?: string;
  variant?: string;
  /** The event of a mail sent without a rule: several share a mail type. */
  event?: string;
  /** The round whose schedule gives a step's deadline; the latest when
   * left out. */
  round?: string | null;
}

/** What names one of a step's mails. */
export type StepMail = Pick<
  MailTarget,
  'trigger' | 'recipient' | 'daysBefore' | 'proposalRole'
>;

/** Whether the rule sends the mail: its event, audience and lead time. The
 * rules of two evaluator roles may both; `useRuleOfMail` tells them apart. */
export const matchesMail = (
  rule: { trigger: string; recipient: string; days_before?: number | null },
  mail: StepMail,
) =>
  rule.trigger === mail.trigger &&
  rule.recipient === mail.recipient &&
  (mail.daysBefore == null || rule.days_before === mail.daysBefore);

/** The mail type the rules of every step send: one wording to the applicant,
 * one to the call team. */
export const STEP_MAIL = 'workflow_step_event';

/** The steps that word the mail type themselves, in place of the call's
 * wording; not those whose own wording is switched off. */
export const stepsWording = (mailType?: CallNotificationMailType) =>
  (mailType?.step_overrides ?? []).filter((row) => row.enabled !== false);

/** The key of the mail type a mail without a step is worded by, as the
 * backend writes it; undefined for a mail named by its event alone. */
export const mailKeyOf = ({ mailType, variant }: MailTarget) =>
  mailType && [mailType, variant].filter(Boolean).join(':');

/** Every preview of the call's mail; of one mail under it. */
export const mailPreviewsKey = (callUuid: string) =>
  ['callMailPreview', callUuid] as const;

const mailPreviewKey = (callUuid: string, target?: MailTarget) =>
  [...mailPreviewsKey(callUuid), target] as const;

export const mailTypesKey = (callUuid: string) =>
  ['callMailTypes', callUuid] as const;

export const mailSettingsKey = (callUuid: string) =>
  ['callMailSettings', callUuid] as const;

/** The notification rules of every step of the call; of one step under it. */
export const callRulesKey = (callUuid: string) =>
  ['callStepNotificationRules', callUuid] as const;

const stepRulesKey = (callUuid: string, step?: string) =>
  [...callRulesKey(callUuid), step] as const;

export const previewQuery = (target: MailTarget) =>
  target.step
    ? {
        step: target.step,
        trigger: target.trigger as any,
        recipient: target.recipient as any,
        ...(target.daysBefore != null
          ? { days_before: target.daysBefore }
          : {}),
        ...(target.round ? { round: target.round } : {}),
      }
    : {
        ...(target.event ? { event: target.event } : {}),
        // An event alone names a mail that no call may word.
        ...(target.mailType || !target.event
          ? { mail_type: target.mailType, variant: target.variant ?? '' }
          : {}),
      };

// DRF's rate limit answers 429 too, "Request was throttled. Expected
// available in N seconds.": waiting a moment does not get past it.
const THROTTLED = /throttled/i;

const errorDetail = (error: any): string =>
  String(error?.detail ?? error?.response?.data?.detail ?? '');

/**
 * Retry a preview the backend turned away as busy (429): it renders one
 * preview of a call at a time, and a page may ask for two at once. Not
 * one turned away by the rate limit.
 */
export const retryBusyPreview = (failureCount: number, error: any) =>
  (error?.status ?? error?.response?.status) === 429 &&
  !THROTTLED.test(errorDetail(error)) &&
  failureCount < 5;

/**
 * Call `request` again while the backend says it is busy rendering
 * another preview of the call, as the previews' queries do: a send made
 * right after an edit meets the draft preview of that edit.
 */
export const retryWhileBusy = async <T>(
  request: () => Promise<T>,
  delay = 600,
): Promise<T> => {
  for (let failures = 0; ; failures++) {
    try {
      return await request();
    } catch (error) {
      if (!retryBusyPreview(failures, error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
};

/** The mail as the call would send it, on a synthetic proposal. */
export const useMailPreview = (
  callUuid: string,
  target: MailTarget,
  enabled = true,
) =>
  useQuery<NotificationPreview>({
    enabled,
    queryKey: mailPreviewKey(callUuid, target),
    queryFn: () =>
      proposalProtectedCallsNotificationPreviewRetrieve({
        path: { uuid: callUuid },
        query: previewQuery(target),
      }).then((response) => response.data),
    // Read again each time it opens: its wording may have changed.
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: retryBusyPreview,
    retryDelay: 600,
    meta: OWN_ERROR_STATE,
  });

/**
 * Every mail type the call may word itself, with its own wording.
 * `refetchOnWindowFocus` as in `useMailSettings`.
 */
export const useMailTypes = (
  callUuid: string,
  refetchOnWindowFocus: boolean | 'always' = false,
) =>
  useQuery<CallNotificationMailType[]>({
    queryKey: mailTypesKey(callUuid),
    queryFn: () =>
      proposalProtectedCallsNotificationMailTypesList({
        path: { uuid: callUuid },
      }).then((response) => response.data ?? []),
    refetchOnWindowFocus,
    retry: false,
    meta: OWN_ERROR_STATE,
  });

/**
 * Every mail the call may switch off, and whether it is sent.
 * `refetchOnWindowFocus` reads them again on coming back to the page, as
 * after switching one on another.
 */
export const useMailSettings = (
  callUuid: string,
  refetchOnWindowFocus: boolean | 'always' = false,
) =>
  useQuery<CallNotificationSetting[]>({
    queryKey: mailSettingsKey(callUuid),
    queryFn: () =>
      proposalProtectedCallsNotificationSettingsList({
        path: { uuid: callUuid },
      }).then((response) => response.data ?? []),
    refetchOnWindowFocus,
    retry: false,
    meta: OWN_ERROR_STATE,
  });

/**
 * The notification rules of one step of the call. Read again whenever the
 * dialog opens: a call template or an evaluator role changes them too.
 */
export const useStepRules = (callUuid: string, step?: string) =>
  useQuery<CallWorkflowStepNotificationRule[]>({
    queryKey: stepRulesKey(callUuid, step),
    queryFn: () =>
      callWorkflowStepNotificationRulesList({
        query: { call_uuid: callUuid, step, page_size: 100 },
      }).then((response) => response.data ?? []),
    enabled: Boolean(step),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    retry: false,
    meta: OWN_ERROR_STATE,
  });

/**
 * The one of the step's rules that sends a mail. Rules name their evaluator
 * role by uuid and the workflow description by key, so the call's roles are
 * read when the role alone tells the rules apart. Undefined when none does.
 */
export const useRuleOfMail = (
  callUuid: string,
  rules: CallWorkflowStepNotificationRule[] | undefined,
  mail: StepMail | undefined,
) => {
  const matching = mail
    ? (rules ?? []).filter((rule) => matchesMail(rule, mail))
    : [];
  const byRole = matching.length > 1 && mail?.proposalRole !== undefined;
  const roles = useCallProposalRoles(
    callUuid,
    byRole && Boolean(mail?.proposalRole),
  );
  const role = roles.data?.find(({ key }) => key === mail?.proposalRole);
  const rule = byRole
    ? matching.find((candidate) =>
        mail?.proposalRole
          ? role && candidate.proposal_role === role.uuid
          : !candidate.proposal_role,
      )
    : matching[0];
  // Not whenever the roles load: the rule's own form reads them too.
  return { rule, isLoading: byRole && roles.isLoading };
};

/** The proposal roles an applicant rule may narrow its audience to. */
export const useProposalTeamRoles = () =>
  useQuery({
    queryKey: ['proposalTeamRoles'],
    queryFn: () =>
      rolesList({
        query: { content_type: 'proposal', is_active: true, page_size: 50 },
      }).then((response) => response.data ?? []),
    refetchOnWindowFocus: false,
    staleTime: 5 * 60 * 1000,
  });
