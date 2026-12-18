import { FunctionComponent, useMemo } from 'react';

import { BaseEventsList } from '@/events/BaseEventsList';
import { translate } from '@/i18n';
import { SelectFilter } from '@/table';
import { useFilterValues } from '@/table/useFilterValues';

import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

/** The event types of each kind of change to an infosystem, by its filter. */
export const EVENT_KINDS: Record<string, string[]> = {
  infosystem: [
    'infosystem_created',
    'infosystem_updated',
    'infosystem_deleted',
  ],
  components: [
    'infosystem_component_created',
    'infosystem_component_updated',
    'infosystem_component_deleted',
    'infosystem_resource_bound',
    'infosystem_resource_unbound',
  ],
  dependencies: [
    'infosystem_dependency_detected',
    'infosystem_dependency_created',
    'infosystem_dependency_updated',
    'infosystem_dependency_confirmed',
    'infosystem_dependency_dismissed',
    'infosystem_dependency_deleted',
    'infosystem_dependency_unbacked',
    'infosystem_dependency_backed',
  ],
  dr_configuration: [
    'dr_policy_updated',
    'dr_store_created',
    'dr_store_updated',
    'dr_store_deleted',
    'dr_profile_created',
    'dr_profile_updated',
    'dr_profile_deleted',
    'dr_gate_created',
    'dr_gate_updated',
    'dr_gate_deleted',
  ],
  dr_operations: [
    'dr_operation_requested',
    'dr_operation_claimed',
    'dr_operation_completed',
    'dr_operation_failed',
    'dr_operation_aborted',
    'dr_operation_abort_requested',
    'dr_operation_timed_out',
    'dr_gate_waiting',
    'dr_gate_cleared',
    'dr_gate_timed_out',
    'dr_validation_completed',
    'dr_validation_failed',
    'dr_rpo_breached',
    'dr_rpo_restored',
  ],
  sharing: ['dr_status_link_created', 'dr_status_link_revoked'],
  roles: ['role_granted', 'role_updated', 'role_revoked'],
};

interface KindOption {
  value: string;
  label: string;
}

const getKindOptions = (): KindOption[] => [
  { value: 'infosystem', label: translate('Infosystem') },
  { value: 'components', label: translate('Components and bindings') },
  { value: 'dependencies', label: translate('Dependencies') },
  { value: 'dr_configuration', label: translate('DR configuration') },
  { value: 'dr_operations', label: translate('DR operations') },
  { value: 'sharing', label: translate('Sharing') },
  { value: 'roles', label: translate('Roles') },
];

const AuditLogFilter: FunctionComponent = () => (
  <SelectFilter
    title={translate('Type')}
    name="kind"
    options={getKindOptions()}
    getValueLabel={(value: KindOption) => value?.label}
    getOptionValue={(option: KindOption) => option.value}
    getOptionLabel={(option: KindOption) => option.label}
    isClearable
    isMulti
    placeholder={translate('Type')}
  />
);

/** The event types of the kinds picked; none picked is every event. */
export const getEventTypes = (kinds?: KindOption[]) =>
  kinds?.length
    ? kinds.flatMap((kind) => EVENT_KINDS[kind.value] || [])
    : undefined;

/** Everything that happened to the infosystem, as a project's audit logs. */
export const InfosystemAuditLog: FunctionComponent = () => {
  const { data: infosystem } = useCurrentInfosystem();
  const tableId = `infosystem-events-${infosystem?.uuid}`;
  const values = useFilterValues(tableId) as { kind?: KindOption[] };
  const eventTypes = getEventTypes(values?.kind);
  const filter = useMemo(
    () => ({
      scope: infosystem?.url,
      ...(eventTypes ? { event_type: eventTypes } : {}),
    }),
    [infosystem?.url, eventTypes?.join(',')],
  );
  if (!infosystem) return null;
  return (
    <BaseEventsList
      table={tableId}
      title={translate('Audit log')}
      filter={filter}
      filters={<AuditLogFilter />}
      initialPageSize={10}
    />
  );
};
