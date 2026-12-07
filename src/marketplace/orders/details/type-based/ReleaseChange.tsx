import { Badge, PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import {
  getReleaseChange,
  getReleaseLabel,
} from '@/marketplace/releases/utils';

import {
  ORDER_LIST_PROPS,
  OrderTypeBasedProps,
  RequestCommentField,
  RequestedByField,
} from './OrderCommonFields';

/** What the offering calls a release, as the order or its offering say. */
export const getOrderReleaseLabel = ({
  order,
  offering,
}: OrderTypeBasedProps) =>
  getReleaseLabel(
    offering?.plugin_options ??
      (order.offering_plugin_options as { release_label?: string }),
  );

/** An update order that moves the resource from one release to another. */
export const ReleaseChange = ({ order, offering }: OrderTypeBasedProps) => {
  const change = getReleaseChange(order.attributes);
  return (
    <PropertyList {...ORDER_LIST_PROPS}>
      <RequestedByField order={order} />
      <RequestCommentField order={order} />
      <PropertyItem
        label={getOrderReleaseLabel({ order, offering })}
        value={
          <span className="inline-flex items-center gap-1.5">
            <Badge variant="neutral" shape="pill" tone="outline">
              {change.from || translate('Not set')}
            </Badge>
            <span aria-hidden="true">→</span>
            <span className="sr-only">{translate('to')}</span>
            <Badge variant="moss" shape="pill" tone="outline">
              {change.to}
            </Badge>
          </span>
        }
      />
    </PropertyList>
  );
};
