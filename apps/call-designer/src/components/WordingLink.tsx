import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { MailTarget } from 'waldur-proposals';
import { AppLink, buttonVariants } from 'waldur-ui';

import { mailWordingUrl } from '../links';

/** A dialog's way to the portal, which words the call's mail. */
export const WordingLink = ({
  callUuid,
  target,
}: {
  callUuid: string;
  target: MailTarget;
}) => (
  <AppLink
    to={mailWordingUrl(callUuid, target)}
    className={buttonVariants({ variant: 'primary', size: 'lg' })}
  >
    {translate('Change the wording in the portal')}
    <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
  </AppLink>
);
