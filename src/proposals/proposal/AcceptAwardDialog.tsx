import { FC } from 'react';
import { Form } from 'react-final-form';
import {
  AwardedResource,
  proposalProposalsCompleteWorkflowStep,
} from 'waldur-js-client';

import { AlertItem } from 'waldur-ui';

import { BooleanGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { awardedResourcesKey } from '@/proposals/awardedResources';
import { usesCallVocabulary } from '@/proposals/presentation';

import { Proposal } from '../types';
import { proposalWorkflowStatesKey } from '../workflow/queries';

/** Form values: whether each optional item is accepted, keyed by its UUID. */
interface AcceptAwardFormValues {
  accept: Record<string, boolean>;
}

/** An awarded item the applicant may decline while accepting the award. */
export const isOptionalItem = (item: AwardedResource) =>
  Boolean(item.requested_offering?.optional_to_accept);

/** The UUIDs of the optional items switched off. */
export const declinedItems = (
  optional: AwardedResource[],
  accept: Record<string, boolean> | undefined,
) => optional.filter((item) => !accept?.[item.uuid]).map((item) => item.uuid);

const itemLabel = (item: AwardedResource) => {
  const name = (item.attributes as Record<string, unknown> | null)?.name;
  const offering = item.requested_offering.offering_name;
  return typeof name === 'string' && name ? `${offering}: ${name}` : offering;
};

interface AcceptAwardDialogProps {
  resolve: {
    proposal: Proposal;
    stepUuid: string;
    awarded: AwardedResource[];
    refetch(): void;
  };
}

/**
 * Accepting an award that holds items the applicant may decline: each
 * optional item is switched on, and an item switched off is declined and not
 * provisioned. Declining them all is declining the award, which the backend
 * refuses here, so the dialog says so before it is sent.
 */
export const AcceptAwardDialog: FC<AcceptAwardDialogProps> = ({ resolve }) => {
  const { proposal, stepUuid, awarded, refetch } = resolve;
  const optional = awarded.filter(isOptionalItem);
  const everyItemOptional = optional.length === awarded.length;

  const accept = useManagedMutation<any, any, AcceptAwardFormValues>({
    mutationFn: (values) =>
      proposalProposalsCompleteWorkflowStep({
        path: { uuid: proposal.uuid },
        body: {
          step_uuid: stepUuid,
          outcome: 'accepted',
          declined_awarded_resources: declinedItems(optional, values.accept),
        },
      }),
    refetch,
    successMessage: usesCallVocabulary()
      ? translate('Award accepted.')
      : translate('Request accepted.'),
    errorMessage: usesCallVocabulary()
      ? translate('Unable to accept the award.')
      : translate('Unable to accept the request.'),
    invalidateQueries: [
      { queryKey: proposalWorkflowStatesKey(proposal.uuid) },
      { queryKey: awardedResourcesKey(proposal.uuid) },
    ],
  });

  const validate = (values: AcceptAwardFormValues) =>
    everyItemOptional &&
    declinedItems(optional, values.accept).length === optional.length
      ? {
          // Not under `accept`, where it would be read as the items' own.
          nothingAccepted: translate(
            'Accept at least one item. To decline everything, decline the award instead.',
          ),
        }
      : {};

  return (
    <Form<AcceptAwardFormValues>
      onSubmit={(values) => accept.mutate(values)}
      initialValues={{
        accept: Object.fromEntries(optional.map((item) => [item.uuid, true])),
      }}
      validate={validate as any}
    >
      {({ handleSubmit, errors }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              usesCallVocabulary()
                ? translate('Accept award')
                : translate('Accept')
            }
            footer={
              <>
                <CloseDialogButton variant="tertiary" />
                <SubmitButton
                  submitting={accept.isPending}
                  label={
                    usesCallVocabulary()
                      ? translate('Accept award')
                      : translate('Accept')
                  }
                />
              </>
            }
          >
            <p className="mb-4">
              {translate(
                'The awarded resources will be provisioned. You may decline the items below: switch an item off to decline it, and it is not provisioned.',
              )}
            </p>
            {optional.map((item) => (
              <BooleanGroup
                key={item.uuid}
                name={`accept.${item.uuid}`}
                label={itemLabel(item)}
                description={item.plan_name || undefined}
              />
            ))}
            {errors?.nothingAccepted && (
              <AlertItem
                variant="warning"
                type="floating"
                className="mt-2"
                title={translate('Nothing would be accepted')}
                body={errors.nothingAccepted}
                data-testid="accept-nothing"
              />
            )}
          </ModalDialog>
        </form>
      )}
    </Form>
  );
};
