import { FunctionComponent, useMemo } from 'react';

import { BaseEventsList } from '@/events/BaseEventsList';
import { translate } from '@/i18n';
import { SelectFilter } from '@/table';
import { useFilterValues } from '@/table/useFilterValues';

import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

/**
 * The event types of each kind of change to an infosystem. The infosystem,
 * component and connection ones follow the backend's naming of the events
 * it is adding; the DR and role ones exist today.
 */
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
    'infosystem_binding_created',
    'infosystem_binding_deleted',
  ],
  connections: [
    'infosystem_dependency_created',
    'infosystem_dependency_updated',
    'infosystem_dependency_deleted',
  ],
  dr: [
    'dr_operation_timed_out',
    'dr_rpo_breached',
    'dr_rpo_restored',
    'dr_validation_completed',
    'dr_validation_failed',
    'dr_gate_waiting',
    'dr_gate_cleared',
    'dr_gate_timed_out',
  ],
  roles: ['role_granted', 'role_revoked', 'role_updated'],
};

interface KindOption {
  value: string;
  label: string;
}

const getKindOptions = (): KindOption[] => [
  { value: 'infosystem', label: translate('Infosystem') },
  { value: 'components', label: translate('Components') },
  { value: 'connections', label: translate('Connections') },
  { value: 'dr', label: translate('Disaster recovery') },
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
