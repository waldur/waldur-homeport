import { OpenStackInstance, Resource } from 'waldur-js-client';

import { isTransitional, vmProblem } from './vm';

/** The status groups the list filters by. */
export type StatusGroup =
  'running' | 'stopped' | 'changing' | 'error' | 'requested';

export const STATUS_GROUPS: StatusGroup[] = [
  'running',
  'stopped',
  'changing',
  'error',
  'requested',
];

/**
 * One row of the VM list: a VM, or a request for one that has no VM yet.
 * Requests sit in the same list, so a request never looks like a second,
 * separate list of machines.
 */
export type VmListRow =
  | {
      kind: 'vm';
      key: string;
      name: string;
      group: StatusGroup;
      quotaName?: string;
      vm: OpenStackInstance;
    }
  | {
      kind: 'request';
      key: string;
      name: string;
      group: 'requested';
      quotaName?: string;
      request: Resource;
    };

export const groupOf = (vm: OpenStackInstance): StatusGroup => {
  if (vmProblem(vm)) return 'error';
  if (isTransitional(vm)) return 'changing';
  if (vm.runtime_state === 'ACTIVE') return 'running';
  if (vm.runtime_state === 'SHUTOFF') return 'stopped';
  return 'changing';
};

/** Requests first (they want attention), then the VMs by name. */
export const buildRows = (
  vms: OpenStackInstance[],
  requests: Resource[],
  quotaNames: Map<string, string>,
): VmListRow[] => [
  ...requests.map((request): VmListRow => ({
    kind: 'request',
    key: `request-${request.uuid}`,
    name: request.name,
    group: 'requested',
    quotaName: request.parent_name ?? undefined,
    request,
  })),
  ...[...vms]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((vm): VmListRow => ({
      kind: 'vm',
      key: `vm-${vm.uuid}`,
      name: vm.name,
      group: groupOf(vm),
      quotaName: quotaNames.get(vm.tenant_uuid),
      vm,
    })),
];

/** How many rows each group holds, for the filter's labels. */
export const countGroups = (rows: VmListRow[]) => {
  const counts = Object.fromEntries(
    STATUS_GROUPS.map((group) => [group, 0]),
  ) as Record<StatusGroup, number>;
  rows.forEach((row) => {
    counts[row.group] += 1;
  });
  return counts;
};

/** Whether a row matches the search: name, address, OS or quota. */
const matches = (row: VmListRow, needle: string) => {
  const haystack =
    row.kind === 'vm'
      ? [
          row.name,
          row.quotaName,
          row.vm.image_name,
          ...(row.vm.external_ips ?? []),
          ...(row.vm.internal_ips ?? []),
        ]
      : [row.name, row.quotaName];
  return haystack.some((value) => value?.toLowerCase().includes(needle));
};

export const filterRows = (
  rows: VmListRow[],
  search: string,
  group: StatusGroup | 'all',
) => {
  const needle = search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (group === 'all' || row.group === group) &&
      (!needle || matches(row, needle)),
  );
};
