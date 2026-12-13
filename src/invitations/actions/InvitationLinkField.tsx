import { CopyField, FormField, FormLabel } from 'waldur-ui';

import { translate } from '@/i18n';

import { getGroupInvitationLink } from '../utils';

export const InvitationLinkField = ({ invitation }) => {
  const link = invitation ? getGroupInvitationLink(invitation) : '';
  return (
    <FormField>
      <FormLabel>{translate('Invitation link')}</FormLabel>
      <CopyField value={link} placeholder={translate('e.g. https://')} solid />
    </FormField>
  );
};
