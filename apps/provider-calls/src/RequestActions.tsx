import { CheckIcon, XIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import {
  ProviderRequestedOffering,
  proposalRequestedOfferingsCancel,
} from 'waldur-js-client';
import { AcceptOfferingRequestDialog } from 'waldur-proposals';
import { useManagedMutation } from 'waldur-shell';
import { ActionsDropdown } from 'waldur-table';
import { MenuActionItem, ModalService } from 'waldur-ui';

import { ACCEPT_CALL_REQUEST, can, useGrants } from './permissions';
import { PROVIDER_CALLS_QUERY_KEY } from './queries';
import { useRoute } from './router';

const invalidateQueries = [{ queryKey: [PROVIDER_CALLS_QUERY_KEY] }];

/**
 * Accept or decline a call's request for one of the provider's offerings.
 * Only a request still waiting has these; the backend refuses any other,
 * and anyone without OFFERING.ACCEPT_CALL_REQUEST on the offering or its
 * organisation (an evaluator, say), so they are not offered to them.
 */
export const RequestActions = ({ row }: { row: ProviderRequestedOffering }) => {
  const grants = useGrants();
  // The listed requests are the selected provider's, so its organisation is
  // the offering's.
  const providerUuid = useRoute().params.get('provider') ?? undefined;
  const decline = useManagedMutation<unknown, unknown, { input?: string }>({
    mutationFn: ({ input }) =>
      proposalRequestedOfferingsCancel({
        path: { uuid: row.uuid },
        body: { reason: input ?? '' },
      }),
    confirmation: {
      title: translate('Decline the request for {offering}?', {
        offering: row.offering_name,
      }),
      body: translate(
        'The call managers of {call} are told, with your reason.',
        { call: row.call_name },
      ),
      options: {
        type: 'danger',
        positiveButton: translate('Decline'),
        showInput: true,
        inputRequired: true,
        inputLabel: translate('Reason'),
      },
    },
    invalidateQueries,
    closeModal: false,
    successMessage: translate('Request declined.'),
    errorMessage: translate('Could not decline the request.'),
  });

  // Hidden, not disabled, while the request is answered: the row leaves the
  // "waiting" list as soon as the answer is in.
  if (
    row.state !== 'requested' ||
    decline.isPending ||
    !can(grants.data, ACCEPT_CALL_REQUEST, {
      offeringUuid: row.offering_uuid,
      customerUuid: providerUuid,
    })
  ) {
    return null;
  }
  // The table's row actions: the 3-dots menu, as every table in the portal.
  return (
    <ActionsDropdown row={row}>
      <MenuActionItem
        label={translate('Accept')}
        iconNode={<CheckIcon weight="bold" />}
        // The portal's dialog: the plan, what each proposal may ask, the
        // call's pools, and a warning when the offering has no managers.
        action={() =>
          ModalService.open(AcceptOfferingRequestDialog, {
            resolve: { row, invalidateQueries },
            size: 'lg',
          })
        }
      />
      <MenuActionItem
        label={translate('Decline')}
        iconNode={<XIcon weight="bold" />}
        iconColor="danger"
        className="text-danger"
        action={() => decline.mutate()}
      />
    </ActionsDropdown>
  );
};
