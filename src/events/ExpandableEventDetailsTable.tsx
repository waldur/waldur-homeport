import { FunctionComponent } from 'react';

import { ExternalLink } from '@/core/ExternalLink';
import { translate } from '@/i18n';
import {
  AllowedAddressPairsChangedContext,
  AllowedAddressPairsDiff,
  RulesChangedContext,
  SecurityGroupRulesDiff,
} from '@/openstack/events';
import {
  getRoleDefinitionDetails,
  RoleDefinitionChangeContext,
  RoleDefinitionChanges,
} from '@/permissions/events';
import { ExpandableContainer } from '@/table/ExpandableContainer';

import { ExpandableEventField } from './ExpandableEventField';
import { Event } from './types';

interface ExpandableEventDetailsTableProps {
  event: Event;
  isStaffOrSupport: boolean;
}

const showLink = (event, isStaffOrSupport) =>
  event.issue_link && isStaffOrSupport;

export const ExpandableEventDetailsTable: FunctionComponent<
  ExpandableEventDetailsTableProps
> = ({ event, isStaffOrSupport }) => (
  <ExpandableContainer asTable>
    {isStaffOrSupport ? (
      <ExpandableEventField
        label={translate('User')}
        state="support-user-manage"
        params={{ user_uuid: event.context.user_uuid }}
        value={event.context.user_full_name || event.context.user_username}
      />
    ) : (
      <ExpandableEventField
        label={translate('User')}
        value={event.context.user_full_name || event.context.user_username}
      />
    )}
    {/* Set when a deployment, a command or a sync made the change, so there is
        no user to name. */}
    {event.context.change_source && !event.context.user_uuid && (
      <ExpandableEventField
        label={translate('Initiated by')}
        value={event.context.initiated_by}
      />
    )}
    <ExpandableEventField
      label={translate('IP address')}
      value={event.context.ip_address}
    />

    {event.context?.auth_method && (
      <ExpandableEventField
        label={translate('Authenticated via')}
        value={
          event.context.auth_method === 'pat'
            ? translate('Personal access token: {name}', {
                name: event.context.pat_name,
              })
            : event.context.auth_method
        }
      />
    )}

    <ExpandableEventField
      label={translate('Event type')}
      value={event.event_type}
    />

    <ExpandableEventField
      label={translate('Event message')}
      value={event.message}
    />

    <ExpandableEventField
      label={translate('Error message')}
      value={event.context.error_message}
    />

    <ExpandableEventField
      label={translate('Organization')}
      value={event.context.customer_name}
      state="organization.events"
      params={{ uuid: event.context.customer_uuid }}
    />

    <ExpandableEventField
      label={translate('Project')}
      value={event.context.project_name}
      state="project.dashboard"
      params={{ uuid: event.context.project_uuid }}
    />

    <ExpandableEventField
      label={translate('Project name')}
      value={event.context.project_name}
    />

    {event.context.project_end_date !== 'None' && (
      <ExpandableEventField
        label={translate('Project end date')}
        value={event.context.project_end_date}
      />
    )}
    <ExpandableEventField
      label={translate('Provider')}
      value={event.context.service_name}
    />

    <ExpandableEventField
      label={translate('Resource')}
      value={event.context.resource_full_name}
      state="marketplace-resource-details"
      params={{
        uuid: event.context.project_uuid,
        resource_uuid: event.context.resource_uuid,
        resource_type: event.context.resource_type,
      }}
    />

    <ExpandableEventField
      label={translate('Resource configuration')}
      value={event.context.resource_configuration}
    />

    <ExpandableEventField
      label={translate('Issue link')}
      value={
        showLink(event, isStaffOrSupport) && (
          <ExternalLink
            label={translate('Open')}
            url={event.context.issue_link}
          />
        )
      }
    />

    {event.context.order && (
      <ExpandableEventField
        key={event.context.order.uuid}
        label={translate('Order')}
        value={event.context.order.uuid}
        state="marketplace-orders.details"
        params={{ order_uuid: event.context.order.uuid }}
      />
    )}

    {event.context.old_value && (
      <ExpandableEventField
        label={translate('Old value')}
        value={event.context.old_value}
      />
    )}

    {event.context.new_value && (
      <ExpandableEventField
        label={translate('New value')}
        value={event.context.new_value}
      />
    )}

    {(event.context.added_rules ||
      event.context.removed_rules ||
      event.context.modified_rules) && (
      <ExpandableEventField
        label={translate('Rule changes')}
        value={
          <SecurityGroupRulesDiff
            context={event.context as RulesChangedContext}
          />
        }
      />
    )}

    {(event.context.added_pairs ||
      event.context.removed_pairs ||
      event.context.modified_pairs) && (
      <ExpandableEventField
        label={translate('Allowed address pair changes')}
        value={
          <AllowedAddressPairsDiff
            context={event.context as AllowedAddressPairsChangedContext}
          />
        }
      />
    )}

    {/* Gated on the same call that renders the row. ExpandableEventField drops
        a falsy value, but a JSX element is truthy even when the component
        renders nothing, so gating on the event type alone left the label
        standing above an empty column. */}
    {getRoleDefinitionDetails(
      event.event_type,
      event.context as RoleDefinitionChangeContext,
    ) && (
      <ExpandableEventField
        label={translate('Role definition')}
        value={
          <RoleDefinitionChanges
            eventType={event.event_type}
            context={event.context as RoleDefinitionChangeContext}
          />
        }
      />
    )}
  </ExpandableContainer>
);
