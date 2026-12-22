import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { proposalExpertContractsExpertsList } from 'waldur-js-client';

import { Badge } from 'waldur-ui';

import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import { canUpdateCall } from '@/proposals/utils';
import { useUser } from '@/workspace/hooks';

export const CALL_EXPERTS_QUERY_KEY = 'CallExperts';

const NOBODY: ReadonlySet<string> = new Set();

/**
 * The experts of ``call`` whose assignments wait for a signed contract: on
 * ``roundUuid`` when given, else on any round of the call. Empty unless the
 * call requires contracts and the viewer runs it.
 */
export const useExpertsWaitingForContract = (
  call: Pick<Call, 'uuid' | 'manager_uuid' | 'requires_expert_contract'>,
  roundUuid?: string,
): ReadonlySet<string> => {
  const user = useUser();
  const enabled =
    Boolean(call.requires_expert_contract) && canUpdateCall(user, call as Call);
  const { data } = useQuery({
    queryKey: [CALL_EXPERTS_QUERY_KEY, call.uuid, roundUuid ?? null],
    queryFn: () =>
      proposalExpertContractsExpertsList({
        query: {
          call_uuid: call.uuid,
          ...(roundUuid ? { round_uuid: roundUuid } : {}),
        },
      }).then(
        ({ data }) =>
          new Set(
            data.filter((row) => row.pending).map((row) => row.user_uuid),
          ) as ReadonlySet<string>,
      ),
    enabled,
    refetchOnWindowFocus: false,
  });
  return (enabled && data) || NOBODY;
};

/** Marks a team member whose role waits for their expert contract. */
export const WaitingForContractBadge: FC<{
  userUuid?: string | null;
  waiting: ReadonlySet<string>;
}> = ({ userUuid, waiting }) =>
  userUuid && waiting.has(userUuid) ? (
    <Badge variant="warning" size="sm" shape="pill" tone="outline">
      {translate('Waiting for contract')}
    </Badge>
  ) : null;

/**
 * ``WaitingForContractBadge`` for a row of the call's own team: the list is
 * read once per call and round, however many rows ask.
 */
export const CallExpertWaitingBadge: FC<{
  call: Pick<Call, 'uuid' | 'manager_uuid' | 'requires_expert_contract'>;
  userUuid?: string | null;
  roundUuid?: string;
}> = ({ call, userUuid, roundUuid }) => {
  const waiting = useExpertsWaitingForContract(call, roundUuid);
  return <WaitingForContractBadge userUuid={userUuid} waiting={waiting} />;
};
