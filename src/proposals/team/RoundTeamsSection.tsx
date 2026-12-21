import { CopyIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import {
  callRoundsCopyTeam,
  ProtectedRound,
  proposalProtectedCallsRoundsList,
  RoundTeamCopyResult,
} from 'waldur-js-client';

import { AlertItem, Menu } from 'waldur-ui';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { RoleEnum } from '@/permissions/enums';
import { Call } from '@/proposals/types';
import { canReadCallReviewers } from '@/proposals/utils';
import { useNotify } from '@/store/notify';
import { useUser } from '@/workspace/hooks';

import { useCanAddTeamMember } from './AddUserButton';
import { RoundPicker } from './RoundPicker';
import { PanelChairBadge, SetPanelChairButton } from './SetPanelChairButton';
import { TeamSection } from './TeamSection';
import {
  useExpertsWaitingForContract,
  WaitingForContractBadge,
} from './WaitingForContract';

const ROUND_ROLES = [RoleEnum.ROUND_PANEL_MEMBER, RoleEnum.ROUND_REVIEWER];

/**
 * Who was left out of a copied team, one sentence each: the toast collapses
 * line breaks. A reason that already names the person is not prefixed again.
 */
const formatSkipped = (skipped: RoundTeamCopyResult['skipped']) =>
  skipped
    .map(({ user_full_name, reason }) =>
      reason.includes(user_full_name) ? reason : `${user_full_name}: ${reason}`,
    )
    .join(' ');

/** Copies another round's team into this one. */
export const CopyTeamMenu: FC<{
  round: ProtectedRound;
  rounds: ProtectedRound[];
  onCopied: () => void;
}> = ({ round, rounds, onCopied }) => {
  const others = rounds.filter((other) => other.uuid !== round.uuid);
  const { showSuccess, showRedirectMessage: showWarning } = useNotify();
  const mutation = useManagedMutation<any, any, ProtectedRound>({
    mutationFn: (from) =>
      callRoundsCopyTeam({
        path: { uuid: round.uuid },
        body: { source_round: from.uuid },
      }),
    // Someone the round may not be given -- a suspended reviewer, say -- is
    // left out, and said so with the reason. An expert without a contract
    // for it is copied, waiting for the contract.
    onSuccess: ({ data }: { data: RoundTeamCopyResult }) => {
      if (!data.skipped.length) {
        showSuccess(translate('The team has been copied.'));
        return;
      }
      showWarning(
        data.granted
          ? translate('The team has been copied, except for:')
          : translate('Nobody could be copied:'),
        formatSkipped(data.skipped),
      );
    },
    errorMessage: translate('Unable to copy the team.'),
    refetch: onCopied,
  });
  if (!others.length) return null;
  return (
    <Menu>
      <Menu.TriggerButton
        variant="tertiary"

        disabled={mutation.isPending}
      >
        <CopyIcon weight="bold" />
        {translate('Copy team from')}
      </Menu.TriggerButton>
      <Menu.Content look="actions" side="bottom" align="end">
        {others.map((other) => (
          <Menu.Item key={other.uuid} onSelect={() => mutation.mutate(other)}>
            {other.name}
          </Menu.Item>
        ))}
      </Menu.Content>
    </Menu>
  );
};

/**
 * The team of each round of a call whose team is per round: its panel
 * members and reviewers, and who of the panel chairs it. Run by whoever
 * runs the call's team, so the call's permissions decide who may change it.
 */
export const RoundTeamsSection: FC<{ call: Call; isReadOnly?: boolean }> = ({
  call,
  isReadOnly,
}) => {
  const user = useUser();
  const { canAddUser } = useCanAddTeamMember(call);
  const { data: rounds, refetch } = useQuery({
    queryKey: ['CallRoundTeams', call.uuid],
    queryFn: () =>
      proposalProtectedCallsRoundsList({
        path: { uuid: call.uuid },
        query: { page_size: 100 },
      }).then((response) =>
        // Earliest first, as the rounds follow each other.
        [...response.data].sort((a, b) =>
          a.start_time.localeCompare(b.start_time),
        ),
      ),
    refetchOnWindowFocus: false,
  });
  const [selected, setSelected] = useState<string>();
  // Bumped after a copy, so the round's team table loads its new members.
  const [copies, setCopies] = useState(0);
  const round = useMemo(
    () => rounds?.find((r) => r.uuid === selected) ?? rounds?.[0],
    [rounds, selected],
  );
  // Who of the round's team waits for their expert contract.
  const waiting = useExpertsWaitingForContract(call, round?.uuid);

  if (!rounds) {
    return <LoadingSpinner />;
  }
  if (!round) {
    return (
      <AlertItem
        variant="info"
        title={translate(
          'The call has no rounds yet: add a round, then name its team here.',
        )}
      />
    );
  }
  const canManage = canAddUser && !isReadOnly;

  return (
    <TeamSection
      key={`${round.uuid}-${copies}`}
      scope={{ ...round, customer_uuid: call.customer_uuid }}
      roles={ROUND_ROLES}
      roleTypes={['round']}
      title={translate('Round team')}
      scopeLabel={round.name}
      headerActions={
        <>
          <RoundPicker
            options={rounds.map((r) => ({ value: r.uuid, label: r.name }))}
            value={round.uuid}
            onChange={setSelected}
          />
          {canManage ? (
            <CopyTeamMenu
              round={round}
              rounds={rounds}
              onCopied={() => {
                refetch();
                setCopies((count) => count + 1);
              }}
            />
          ) : null}
        </>
      }
      canManageMembers={canManage}
      readOnlyMode={!canManage}
      showReviewerProfiles={canReadCallReviewers(user, call)}
      extraRowActions={
        canManage
          ? ({ row }) => (
              <SetPanelChairButton
                permission={row}
                call={call}
                round={round}
                refetch={() => refetch()}
              />
            )
          : undefined
      }
      hasExtraRowActions={(row) =>
        row.role_name === RoleEnum.ROUND_PANEL_MEMBER
      }
      roleSuffix={(row) => (
        <>
          <PanelChairBadge row={row} call={round} />
          <WaitingForContractBadge userUuid={row.user_uuid} waiting={waiting} />
        </>
      )}
    />
  );
};
