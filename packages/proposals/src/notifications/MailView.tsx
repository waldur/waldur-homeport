import { FC, useMemo } from 'react';
import { formatDateTime, translate } from 'waldur-i18n-runtime';
import { NotificationPreview } from 'waldur-js-client';
import { PropertyItem, PropertyList, sanitizeHtml } from 'waldur-ui';

import { deadlineSourceLabel } from '../schedule/roundSchedule';

import { sourceLabel } from './labels';

/** Where the example deadline of a step's mail comes from. */
const mailDeadlineSourceLabel = (source: string | null | undefined) =>
  source === 'example'
    ? translate('an example: the step has no duration or due date')
    : deadlineSourceLabel(source);

/** The label column of the mail's fields, so their values line up. */
const LABEL_WIDTH = '120px';

type PreviewedMail = Pick<NotificationPreview, 'subject' | 'html'> &
  Partial<
    Pick<
      NotificationPreview,
      'source' | 'enabled' | 'deadline' | 'deadline_source'
    >
  >;

/** The mail's HTML, sanitised. */
const MailBody: FC<{ html: string }> = ({ html }) => {
  const safe = useMemo(() => sanitizeHtml(html), [html]);
  return (
    <span className="rich-text" dangerouslySetInnerHTML={{ __html: safe }} />
  );
};

/**
 * A mail as recipients see it: its subject, whose wording it is, whether it
 * is sent, and its body.
 */
export const MailView: FC<{ mail: PreviewedMail }> = ({ mail }) => (
  <PropertyList
    variant="summary"
    termWidth={LABEL_WIDTH}
    data-testid="mail-view"
  >
    <PropertyItem
      label={translate('Subject')}
      value={<span data-testid="mail-subject">{mail.subject}</span>}
    />
    {mail.source && (
      <PropertyItem
        label={translate('Wording')}
        value={sourceLabel(mail.source)}
      />
    )}
    {mail.deadline && (
      <PropertyItem
        label={translate('Deadline')}
        value={
          <span data-testid="mail-deadline">
            {[
              formatDateTime(mail.deadline),
              mailDeadlineSourceLabel(mail.deadline_source),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        }
      />
    )}
    {mail.enabled === false && (
      <PropertyItem
        label={translate('Sending')}
        value={translate('Switched off: not sent')}
      />
    )}
    <PropertyItem
      label={translate('Body')}
      value={mail.html.trim() ? <MailBody html={mail.html} /> : null}
      hideIfEmpty={false}
      data-testid="mail-body"
    />
  </PropertyList>
);
