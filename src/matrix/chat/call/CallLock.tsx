import { LockSimpleIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { Tooltip } from 'waldur-ui';

import { translate } from '@/i18n';

/** One sign for the whole call that its media is encrypted end to end. */
export const CallLock: FC = () => (
  <Tooltip label={translate('End-to-end encrypted')} side="bottom">
    <span
      role="img"
      aria-label={translate('End-to-end encrypted')}
      className="inline-flex shrink-0 self-center text-quaternary"
    >
      <LockSimpleIcon size={16} weight="bold" />
    </span>
  </Tooltip>
);
