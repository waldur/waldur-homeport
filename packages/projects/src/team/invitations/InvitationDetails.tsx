import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Invitation } from 'waldur-js-client';
import { ExpandableContainer } from 'waldur-table';
import { CodeLine } from 'waldur-ui';

import { formatRoleType } from '../roleLabels';

/** The page where the person invited accepts. */
export const getInvitationLink = (invitation: Pick<Invitation, 'uuid'>) =>
  `${location.origin}/invitation/${invitation.uuid}/`;

/** An invitation's link, message and delivery, below its row. */
export const InvitationDetails: FC<{
  invitation: Invitation;
  /** What the deployment adds below the message of every mail. */
  mailFooter?: string;
}> = ({ invitation: row, mailFooter }) => (
  <ExpandableContainer>
    <p>
      <b>{translate('Invitation link')}: </b>
      <CodeLine variant="inline" copyable>
        {getInvitationLink(row)}
      </CodeLine>
    </p>
    {row.civil_number && (
      <p>
        <b>{translate('Civil number')}: </b>
        {row.civil_number}
      </p>
    )}
    {row.scope_type && (
      <p>
        <b>{translate('Scope type')}: </b>
        {formatRoleType(row.scope_type)}
      </p>
    )}
    {row.scope_name && (
      <p>
        <b>{translate('Scope name')}: </b>
        {row.scope_name}
      </p>
    )}
    {row.extra_invitation_text && (
      <p className="whitespace-pre-line">
        <b>{translate('Message')}: </b>
        {row.extra_invitation_text}
        {'\n\n'}
        {mailFooter}
      </p>
    )}
    <p>
      <b>{translate('Execution state')}: </b>
      {row.execution_state}
    </p>
    {row.error_message && (
      <p>
        <b>{translate('Error message')}: </b> {row.error_message}
      </p>
    )}
  </ExpandableContainer>
);
