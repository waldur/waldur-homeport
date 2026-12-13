import { FC, useMemo } from 'react';
import { FieldRenderProps } from 'react-final-form';

import {
  FormField,
  FormLabel,
  FormText,
  PropertyCard,
  PropertyList,
} from 'waldur-ui';

import { EditFieldProvider, withEditField } from '@/form/editFields';
import { SelectField } from '@/form/select/SelectField';
import { translate } from '@/i18n';
import { Call } from '@/proposals/types';
import { useUpdateCall } from '@/proposals/update/useUpdateCall';
import { getCallReadOnlyReason } from '@/proposals/utils';

const getTeamScopeOptions = () => [
  { value: 'call', label: translate('The same for every round') },
  { value: 'round', label: translate('Per round') },
];

type Option = { value: string; label: string };

/** Where the team is named and, on a switch to per round, which rounds get
 * the call's team. */
interface TeamDraft {
  scope: string;
  rounds: string[];
}

// The two selects are parts of one value, not form fields of their own.
const noop = () => undefined;

/**
 * Picks where the team is named. A switch to per round also names the
 * rounds that get the call's team, none picked beforehand: a round's team
 * may read its proposals.
 */
const TeamScopeField: FC<
  FieldRenderProps<TeamDraft> & {
    current: string;
    options: Option[];
    roundOptions: Option[];
  }
> = ({ input, current, options, roundOptions }) => {
  const draft: TeamDraft = input.value || { scope: current, rounds: [] };
  const toPerRound = current !== 'round' && draft.scope === 'round';
  return (
    <div className="flex flex-col gap-5">
      <SelectField
        input={{
          name: `${input.name}.scope`,
          value: draft.scope,
          onChange: (scope: string) => input.onChange({ ...draft, scope }),
          onBlur: noop,
          onFocus: noop,
        }}
        options={options}
        simpleValue
        isClearable={false}
      />
      {toPerRound ? (
        <FormField>
          <FormLabel>{translate('Rounds that get the team')}</FormLabel>
          <SelectField
            input={{
              name: `${input.name}.rounds`,
              value: draft.rounds,
              onChange: (rounds: string[]) =>
                input.onChange({ ...draft, rounds: rounds ?? [] }),
              onBlur: noop,
              onFocus: noop,
            }}
            options={roundOptions}
            simpleValue
            isMulti
            placeholder={translate('No round')}
          />
          <FormText as="div">
            {translate(
              "The other rounds start with no team. Give a round its team once its members may read the round's proposals.",
            )}
          </FormText>
        </FormField>
      ) : null}
    </div>
  );
};

const TeamScopeEditField = withEditField(TeamScopeField);

/**
 * Where the call's panel members and reviewers are named: on the call, the
 * same for every round, or on each round, its own. Switching to per round
 * moves the team, its panel chair seats and its reviewer pool to the rounds
 * picked; the others start with none. The call's managers run every round
 * either way.
 */
export const CallTeamScopeSetting: FC<{
  call: Call;
  refetch: () => void;
  readOnly?: boolean;
}> = ({ call, refetch, readOnly }) => {
  const updateCall = useUpdateCall(call, refetch);
  const options = useMemo(getTeamScopeOptions, []);
  const roundOptions = useMemo(
    () =>
      // Earliest first, as the rounds follow each other.
      [...(call.rounds ?? [])]
        .sort((a, b) => a.start_time.localeCompare(b.start_time))
        .map((round) => ({ value: round.uuid, label: round.name })),
    [call.rounds],
  );
  // The team is edited as one value, `team`, and saved as the call's
  // team_scope and, on a switch to per round, team_rounds.
  const scope = useMemo(
    () => ({ ...call, team: { scope: call.team_scope, rounds: [] } }),
    [call],
  );
  const save = ({ team }: { team: TeamDraft }) =>
    updateCall({
      team_scope: team.scope,
      ...(team.scope === 'round' &&
        call.team_scope !== 'round' && { team_rounds: team.rounds }),
    });
  // The backend locks the scope once a round has begun evaluation or a
  // proposal's workflow has started, and tells the call so.
  const lockedReason = readOnly
    ? getCallReadOnlyReason(call)
    : call.team_scope_locked
      ? translate(
          'Evaluation has begun in a round of the call, so its team stays where it is named.',
        )
      : undefined;

  return (
    <PropertyCard bordered title={translate('Team settings')} className="mb-5">
      <EditFieldProvider
        scope={scope}
        callback={save}
        readOnlyReason={lockedReason}
      >
        <PropertyList>
          <TeamScopeEditField
            name="team"
            label={translate('Panel members and reviewers')}
            description={translate(
              'Switching to per round moves the panel members, reviewers, panel chair seats and reviewer pool to the rounds you pick; the other rounds start with no team. It cannot be switched again once a round has begun evaluation.',
            )}
            descriptionInEditOnly
            current={call.team_scope}
            options={options}
            roundOptions={roundOptions}
            disabled={Boolean(lockedReason)}
            renderValue={(value: TeamDraft) =>
              options.find((o) => o.value === value?.scope)?.label ||
              options[0].label
            }
          />
        </PropertyList>
      </EditFieldProvider>
    </PropertyCard>
  );
};
