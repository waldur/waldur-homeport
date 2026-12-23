import { useQueryClient } from '@tanstack/react-query';
import {
  BooleanEditField,
  EditFieldProvider,
  NumberEditField,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  ProtectedCall,
  proposalProtectedCallsPartialUpdate,
} from 'waldur-js-client';
import { getCallReadOnlyReason } from 'waldur-proposals';
import { useManagedMutation } from 'waldur-shell';
import { PropertyCard, PropertyList } from 'waldur-ui';

import { callChanged, isArchived } from '../queries';

type EvaluatorPickSettings = Pick<
  ProtectedCall,
  | 'evaluators_need_availability'
  | 'evaluator_picks_need_approval'
  | 'evaluator_workload_limit'
>;

const workloadLimit = (value: unknown) => {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const limit = Number(value);
  // The largest the call keeps.
  return Number.isInteger(limit) && limit >= 1 && limit <= 32767
    ? undefined
    : translate('Enter a whole number from 1 to 32767, or leave it empty.');
};

const yesNo = (value?: boolean) => (value ? translate('Yes') : translate('No'));

/**
 * The call's settings for who may be picked as an evaluator and how a pick
 * takes effect. The portal does not offer them.
 */
export const EvaluatorPicksCard = ({ call }: { call: ProtectedCall }) => {
  const queryClient = useQueryClient();
  const readOnly = isArchived(call);
  const { mutateAsync: update } = useManagedMutation({
    mutationFn: (body: Partial<EvaluatorPickSettings>) =>
      proposalProtectedCallsPartialUpdate({
        path: { uuid: call.uuid },
        body,
      }),
    refetch: async () => {
      await callChanged(queryClient);
    },
    successMessage: translate('The call has been updated.'),
    errorMessage: translate('Unable to update the call.'),
    closeModal: false,
  });

  return (
    <PropertyCard
      bordered
      title={translate('How evaluators are picked')}
      className="mb-4"
    >
      <PropertyList>
        <EditFieldProvider
          scope={call}
          callback={update}
          readOnlyReason={readOnly ? getCallReadOnlyReason(call) : undefined}
        >
          <BooleanEditField
            name="evaluators_need_availability"
            label={translate('Only available experts')}
            description={translate(
              "A role held by members of the proposal's panel, such as a rapporteur, goes only to members available for the proposal's round: as the call managers decided, or else as the expert answered. A member who has not answered is not available.",
            )}
            disabled={readOnly}
            renderValue={yesNo}
          />
          <BooleanEditField
            name="evaluator_picks_need_approval"
            label={translate("Picks need a call manager's approval")}
            description={translate(
              'A pick made by anyone but a call manager, such as the panel chair in an assignment step, stays proposed until a call manager approves it, and the person has no access to the proposal until then. A rejected pick goes back to whoever made it, with the reason.',
            )}
            disabled={readOnly}
            renderValue={yesNo}
          />
          <NumberEditField
            name="evaluator_workload_limit"
            label={translate('Workload warning')}
            description={translate(
              'How many proposals of one round an expert may hold an evaluator role on before the picker warns about their workload. Nothing is refused. Leave empty for no warning.',
            )}
            step={1}
            validate={workloadLimit}
            emptyValue={null}
            disabled={readOnly}
            renderValue={(limit?: number | null) =>
              limit
                ? translate('After {count} proposals in a round', {
                    count: limit,
                  })
                : translate('No warning')
            }
          />
        </EditFieldProvider>
      </PropertyList>
    </PropertyCard>
  );
};
