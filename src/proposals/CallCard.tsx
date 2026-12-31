import { useRouter } from '@uirouter/react';
import { FC } from 'react';

import { CallCard as SharedCallCard } from 'waldur-proposals';

import { Link } from '@/core/Link';
import { translate } from '@/i18n';

import { PublicCallApplyButton } from './details/PublicCallApplyButton';
import { Call } from './types';

/** The shared call card, with the portal's Apply button and call page. */
export const CallCard: FC<{ call: Call }> = ({ call }) => {
  const router = useRouter();
  return (
    <SharedCallCard
      call={call}
      onOpen={() =>
        router.stateService.go('public-call.details', { call_uuid: call.uuid })
      }
      actions={
        <>
          <PublicCallApplyButton
            call={call}
            title={translate('Apply to call')}
            variant="text-primary"
            size="sm"
          />
          <Link
            state="public-call.details"
            params={{ call_uuid: call.uuid }}
            buttonVariant="text-primary"
            buttonSize="sm"
          >
            {translate('Details')}
          </Link>
        </>
      }
    />
  );
};
