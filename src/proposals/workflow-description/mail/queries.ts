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
  proposalProtectedCallsRetrieve,
  rolesList,
} from 'waldur-js-client';

import { OWN_ERROR_STATE } from '@/core/queryRetry';

/** What a mail dialog shows: a rule's cell, or a mail type. */
export interface MailTarget {
  step?: string;
  stepName?: string;
  trigger?: string;
  recipient?: string;
  daysBefore?: number | null;
  mailType?: string;
  variant?: string;
  /** The round whose schedule gives a step's deadline; the latest when
   * left out. */
  round?: string | null;
}

const mailPreviewKey = (callUuid: string, target?: MailTarget) =>
  ['callMailPreview', callUuid, target] as const;

export const mailTypesKey = (callUuid: string) =>
  ['callMailTypes', callUuid] as const;

export const mailSettingsKey = (callUuid: string) =>
  ['callMailSettings', callUuid] as const;

export const stepRulesKey = (callUuid: string, step?: string) =>
  ['callStepNotificationRules', callUuid, step] as const;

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
    : { mail_type: target.mailType, variant: target.variant ?? '' };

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
    refetchOnWindowFocus: false,
    retry: retryBusyPreview,
    retryDelay: 600,
    meta: OWN_ERROR_STATE,
  });

/** Every mail type the call may word itself, with its own wording. */
export const useMailTypes = (callUuid: string) =>
  useQuery<CallNotificationMailType[]>({
    queryKey: mailTypesKey(callUuid),
    queryFn: () =>
      proposalProtectedCallsNotificationMailTypesList({
        path: { uuid: callUuid },
      }).then((response) => response.data ?? []),
    refetchOnWindowFocus: false,
    retry: false,
    meta: OWN_ERROR_STATE,
  });

/** Every mail the call may switch off, and whether it is sent. */
export const useMailSettings = (callUuid: string) =>
  useQuery<CallNotificationSetting[]>({
    queryKey: mailSettingsKey(callUuid),
    queryFn: () =>
      proposalProtectedCallsNotificationSettingsList({
        path: { uuid: callUuid },
      }).then((response) => response.data ?? []),
    refetchOnWindowFocus: false,
    retry: false,
    meta: OWN_ERROR_STATE,
  });

/** The notification rules of one step of the call. */
export const useStepRules = (callUuid: string, step?: string) =>
  useQuery<CallWorkflowStepNotificationRule[]>({
    queryKey: stepRulesKey(callUuid, step),
    queryFn: () =>
      callWorkflowStepNotificationRulesList({
        query: { call_uuid: callUuid, step, page_size: 100 },
      }).then((response) => response.data ?? []),
    enabled: Boolean(step),
    refetchOnWindowFocus: false,
    retry: false,
    meta: OWN_ERROR_STATE,
  });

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

/** The call, shared with the call's edit page. */
export const useCallForMail = (callUuid: string) =>
  useQuery({
    queryKey: ['CallUpdateContainer', callUuid],
    queryFn: () =>
      proposalProtectedCallsRetrieve({ path: { uuid: callUuid } }).then(
        (response) => response.data,
      ),
    refetchOnWindowFocus: false,
  });
