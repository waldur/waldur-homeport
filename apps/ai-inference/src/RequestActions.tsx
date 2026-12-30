import { translate } from 'waldur-i18n-runtime';
import { Resource } from 'waldur-js-client';
import { OrderRequestButtons, useOrderRequest } from 'waldur-marketplace';

import { QUERY_KEY } from './queries';

/** Approve, Decline and Withdraw on the card of a requested service. */
export const RequestActions = ({
  resource,
  username,
}: {
  resource: Resource;
  username?: string;
}) => {
  const name = resource.offering_name;
  const request = useOrderRequest({
    resourceUuid: resource.uuid,
    order: resource.order_in_progress,
    name,
    username,
    queryKey: [QUERY_KEY],
    texts: {
      approveTitle: translate('Add {name} to the project?', { name }),
      approveBody: translate(
        'The provider then sets it up. The project pays for what its keys use, within the limits asked for.',
      ),
      approved: translate('{name} is approved', { name }),
      approvedDescription: translate('The provider sets it up next.'),
      withdrawBody: translate('Nothing has been set up or billed for it.'),
    },
  });
  return <OrderRequestButtons request={request} look="card" />;
};
