import { CrownIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Form } from 'react-final-form';
import {
  CallPanel,
  callRoundsSetDomainPanelChair,
  proposalProtectedCallsRoundsList,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import { SelectGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { Call } from '../../types';

import { roundChairOf } from './utils';

interface SetRoundChairValues {
  round: string;
  chair: string | null;
}

interface Option {
  uuid: string;
  label: string;
}

/**
 * Names a panel's chair for one round of a call whose team is per round.
 * The chair is one of the panel's members who sits on that round's panel;
 * the backend refuses anyone else, and on a call requiring expert
 * contracts anyone without one signed for the round.
 */
export const SetRoundChairDialog = ({
  resolve,
}: {
  resolve: { call: Call; panel: CallPanel; refetch(): void };
}) => {
  const { call, panel, refetch } = resolve;
  const { data: rounds = [], isLoading } = useQuery({
    queryKey: ['CallPanelRounds', call.uuid],
    queryFn: () =>
      proposalProtectedCallsRoundsList({
        path: { uuid: call.uuid },
        query: { page_size: 100 },
      }).then(({ data }) =>
        [...data]
          .sort((a, b) => a.start_time.localeCompare(b.start_time))
          .map((round) => ({ uuid: round.uuid, label: round.name })),
      ),
    refetchOnWindowFocus: false,
  });
  const members: Option[] = panel.member_details.map((member) => ({
    uuid: member.uuid,
    label: member.full_name,
  }));

  const mutation = useManagedMutation<any, any, SetRoundChairValues>({
    mutationFn: (values) =>
      callRoundsSetDomainPanelChair({
        path: { uuid: values.round },
        body: { panel: panel.uuid, chair: values.chair ?? null },
      }),
    successMessage: translate("The panel's chair has been updated."),
    errorMessage: translate("Unable to update the panel's chair."),
    refetch,
  });

  return (
    <Form<SetRoundChairValues>
      initialValues={{ round: undefined, chair: null }}
      onSubmit={(values) => mutation.mutateAsync(values)}
      render={({ handleSubmit, submitting, invalid, form }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Chair of {panel} per round', {
              panel: panel.name,
            })}
            subtitle={translate(
              "The call names its team per round: each round has its own chair of the panel, one of the panel's members sitting on that round's panel. A chair replaced loses the evaluator roles held as the panel's chair in that round.",
            )}
            iconNode={<CrownIcon weight="bold" />}
            iconColor="warning"
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Save')}
                  variant="primary"
                />
              </>
            }
          >
            <SelectGroup
              name="round"
              label={translate('Round')}
              required={true}
              validate={required}
              options={rounds}
              getOptionValue={(option: Option) => option.uuid}
              getOptionLabel={(option: Option) => option.label}
              simpleValue={true}
              isLoading={isLoading}
              // The field keeps the uuid itself; this is handed the option.
              // The round's current chair is what the dialog starts from.
              onChange={(option: Option | null) =>
                form.change(
                  'chair',
                  option ? roundChairOf(panel, option.uuid) : null,
                )
              }
            />
            <SelectGroup
              name="chair"
              label={translate('Chair')}
              description={translate(
                'Leave empty to clear the round’s chair of this panel.',
              )}
              options={members}
              getOptionValue={(option: Option) => option.uuid}
              getOptionLabel={(option: Option) => option.label}
              simpleValue={true}
              isClearable={true}
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};
