import {
  CallRoundsSentEmailsListData,
  NotificationDeliveryStatusEnum,
} from 'waldur-js-client';

import type { BadgeVariant } from 'waldur-ui';

import { ENV } from '@/core/config';
import { translate } from '@/i18n';
import { ExportFileFormat } from '@/proposals/manage/panelExportUrl';
import { getProposalStateOptions } from '@/proposals/utils';
import {
  mailLabel,
  MAIL_TRIGGERS,
} from '@/proposals/workflow-description/mail/labels';

export type SentEmailsFilter = NonNullable<
  CallRoundsSentEmailsListData['query']
>;

/**
 * What a round's mail can be filtered by: the outcomes first, as the results
 * mail is what a round's mail is mostly checked for, then the other states a
 * proposal's mail announces and the events of its steps.
 */
export const sentEmailTriggerOptions = () => {
  const states = getProposalStateOptions().map(({ value }) => value as string);
  const outcomes = ['accepted', 'rejected'];
  return [
    ...outcomes,
    ...states.filter((state) => state !== 'draft' && !outcomes.includes(state)),
    ...MAIL_TRIGGERS,
  ].map((trigger) => ({
    value: trigger,
    label:
      // The API logs both mails of a submission under the one event, so the
      // option says it finds both.
      trigger === 'submitted'
        ? translate('Proposal submitted (to applicants and call managers)')
        : mailLabel({ trigger }),
  }));
};

/** How far a copy got. Nothing is known of it past the mail server. */
export const deliveryStatus = (
  status: NotificationDeliveryStatusEnum,
): { label: string; variant: BadgeVariant; hint: string } =>
  ({
    sent: {
      label: translate('Handed over'),
      variant: 'success' as const,
      hint: translate(
        'The mail server accepted it. Mail returned later is not seen here.',
      ),
    },
    failed: {
      label: translate('Failed'),
      variant: 'danger' as const,
      hint: translate('The mail server could not be reached or refused it.'),
    },
    disabled: {
      label: translate('Switched off'),
      variant: 'neutral' as const,
      hint: translate(
        'Not sent: this notification is switched off, on this call or on the whole site.',
      ),
    },
    opted_out: {
      label: translate('Opted out'),
      variant: 'neutral' as const,
      hint: translate('Not sent: the recipient switched this mail off.'),
    },
  })[status];

/** The export of the rows the list shows, under the same filters. */
export const sentEmailsExportUrl = (
  roundUuid: string,
  fileFormat: ExportFileFormat,
  filter: SentEmailsFilter,
): string => {
  const query = new URLSearchParams({ file_format: fileFormat });
  (['trigger', 'status'] as const).forEach((key) =>
    filter[key]?.forEach((value) => query.append(key, value)),
  );
  if (filter.proposal_uuid) query.set('proposal_uuid', filter.proposal_uuid);
  return `${ENV.apiEndpoint}api/call-rounds/${roundUuid}/export-sent-emails/?${query}`;
};
