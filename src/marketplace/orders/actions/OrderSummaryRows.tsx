import { FC } from 'react';
import { OrderDetails } from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';

import { ResourceNameField } from '../list/ResourceNameField';
import { getOrderType } from '../utils';

/**
 * A resource name at least this long that begins the project's name was cut
 * from it: the backend limits a resource name to 150 characters (a project
 * name may be up to 500), and a name cut to fit lands at or just under it.
 */
const SHORTENED_NAME_MIN_LENGTH = 140;

/**
 * The resource's name, when the project's name already says it: the two are
 * the same, or the resource's name is the project's cut short to fit the
 * resource name limit. Integrations that create both through the API
 * (EuroHPC allocations) name the resource after the project.
 *
 * A short name that only begins the project's ("Climate" in "Climate
 * modelling") is the resource's own and keeps its row.
 */
export const nameRepeatsProject = (
  rawResourceName?: string,
  rawProjectName?: string,
): boolean => {
  const resourceName = (rawResourceName || '').trim();
  const projectName = (rawProjectName || '').trim();
  if (!resourceName) {
    return false;
  }
  return (
    resourceName === projectName ||
    (resourceName.length >= SHORTENED_NAME_MIN_LENGTH &&
      projectName.startsWith(resourceName))
  );
};

export const resourceNameRepeatsProject = (order: OrderDetails): boolean => {
  const attributes = order.attributes as { name?: string } | undefined;
  return nameRepeatsProject(
    attributes?.name || order.resource_name,
    order.project_name,
  );
};

/**
 * Identifies the order a provider is about to approve or reject, so that a
 * mis-clicked row is caught before the action is confirmed.
 *
 * Shown inside dialogs: the list's default label column is sized for a full
 * page (it follows the page's width, not the dialog's), which leaves the
 * values only a sliver of a dialog. A fixed narrow label column gives the
 * values the rest.
 */
export const OrderSummaryRows: FC<{ order: OrderDetails }> = ({ order }) => {
  return (
    <PropertyList hideActions detailsMode termWidth="md">
      {resourceNameRepeatsProject(order) ? (
        <PropertyItem
          label={translate('Resource / Project')}
          value={order.project_name}
        />
      ) : (
        <>
          <PropertyItem
            label={translate('Resource')}
            value={<ResourceNameField row={order} />}
          />
          <PropertyItem
            label={translate('Project')}
            value={order.project_name}
          />
        </>
      )}
      <PropertyItem
        label={translate('Client organization')}
        value={order.customer_name}
      />
      <PropertyItem label={translate('Offering')} value={order.offering_name} />
      <PropertyItem
        label={translate('Type')}
        value={getOrderType(order).label}
      />
    </PropertyList>
  );
};
