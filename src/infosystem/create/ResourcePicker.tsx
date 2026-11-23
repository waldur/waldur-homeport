import { FC, useEffect, useMemo, useState } from 'react';
import type {
  ContainerResource,
  HeldResource,
  Resource,
} from 'waldur-js-client';

import { Badge, FormText, Switch } from 'waldur-ui';

import { translate } from '@/i18n';
import { createClientPaginatedFetcher } from '@/table/api';
import {
  InfosystemDiscoverResourcesFilter,
  InfosystemDiscoverResourcesFilterFormId,
  selectInfosystemDiscoverResourcesFilter,
} from '@/table/generated/InfosystemDiscoverResourcesFilter';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import {
  canShareHere,
  describeContainer,
  getContainerKind,
  getKindTitle,
  getResourceContext,
  getResourceFacts,
  getResourceKind,
  normalizeUuid,
} from './model';

const heldLabel = (row: HeldResource) =>
  row.infosystem_name
    ? translate('In {name}', { name: row.infosystem_name })
    : translate('In another infosystem');

/** The badge of a resource whose component can be shared here. */
const sharedLabel = (row: HeldResource, used: boolean) =>
  used
    ? translate('Shared: {component} from {infosystem}', {
        component: row.component_name,
        infosystem: row.infosystem_name,
      })
    : translate('Can be used from {infosystem}', {
        infosystem: row.infosystem_name,
      });

/** A resource as a row: what the search looks through, and its details. */
interface PickerRow extends Resource {
  search_text: string;
  details: string;
}

export interface ResourcePickerProps {
  /** Names the table, so that its search and filters are its own. */
  tableId: string;
  organizationUuid: string;
  resources: Resource[];
  /** An infosystem of the whole organization lists the project of each. */
  showProject: boolean;
  held: Map<string, HeldResource>;
  containers?: ContainerResource[];
  /** The infosystem discovered for: its own components are not shared. */
  infosystemUuid?: string;
  isChecked(uuid: string): boolean;
  isAuto(uuid: string): boolean;
  /** Whether the component holding the resource is used here already. */
  isReferenced(row: HeldResource): boolean;
  /**
   * Uses, or stops using, the component of another infosystem that holds
   * the resource, as a shared component of this one.
   */
  onToggleReference(row: HeldResource, on: boolean): void;
  onToggle(resource: Resource, checked: boolean): void;
  /** Chooses, or leaves out, every one of the resources at once. */
  onToggleMany(resources: Resource[], checked: boolean): void;
}

/**
 * The resources to discover components from, as a table: searched by name
 * or address, filtered by project and category, a page at a time. The rows
 * are held in memory, so that those another component holds can be left
 * out until asked for; they cannot be chosen. Those another infosystem of
 * the organization holds, where the user may change it, are always listed:
 * choosing one uses its component here, shared, rather than the resource.
 */
export const ResourcePicker: FC<ResourcePickerProps> = ({
  tableId,
  organizationUuid,
  resources,
  showProject,
  held,
  containers,
  infosystemUuid,
  isChecked,
  isAuto,
  isReferenced,
  onToggleReference,
  onToggle,
  onToggleMany,
}) => {
  const [showHeld, setShowHeld] = useState(false);
  const isHeld = (resource: Resource) => held.has(normalizeUuid(resource.uuid));
  const shareable = (resource: Resource) => {
    const holder = held.get(normalizeUuid(resource.uuid));
    return canShareHere(holder, infosystemUuid) ? holder : undefined;
  };
  // Hidden until asked for: held resources whose component cannot be shared.
  const heldCount = resources.filter(
    (resource) => isHeld(resource) && !shareable(resource),
  ).length;

  const values = useFilterValues(InfosystemDiscoverResourcesFilterFormId);
  const filter = useMemo(
    () => selectInfosystemDiscoverResourcesFilter(values),
    [values],
  );

  const rows = useMemo<PickerRow[]>(
    () =>
      resources
        .filter(
          (resource) =>
            (showHeld ||
              !held.has(normalizeUuid(resource.uuid)) ||
              canShareHere(
                held.get(normalizeUuid(resource.uuid)),
                infosystemUuid,
              )) &&
            (!filter.project_uuid ||
              normalizeUuid(resource.project_uuid) ===
                normalizeUuid(filter.project_uuid)) &&
            (!filter.category_uuid ||
              normalizeUuid(resource.category_uuid) ===
                normalizeUuid(filter.category_uuid)),
        )
        .map((resource) => {
          const facts = getResourceFacts(resource);
          const context = getResourceContext(resource, resources, containers);
          const details = [context, ...facts].filter(Boolean).join(' · ');
          return {
            ...resource,
            details,
            search_text: [resource.name, details].join(' '),
          };
        }),
    [resources, containers, held, showHeld, filter],
  );

  const tableProps = useTable({
    table: tableId,
    fetchData: createClientPaginatedFetcher(rows, {
      queryField: 'search_text',
    }),
    queryField: 'search_text',
  });
  // The fetcher closes over the rows: fetch again when they change.
  useEffect(() => {
    tableProps.fetch();
  }, [rows]);

  const columns = useMemo<Column<PickerRow>[]>(
    () =>
      [
        {
          title: translate('Name'),
          render: ({ row }) => {
            const holder = held.get(normalizeUuid(row.uuid));
            const containerKind = getContainerKind(row.offering_type);
            const shared = canShareHere(holder, infosystemUuid);
            const used = shared && isReferenced(holder);
            return (
              <div data-testid="scope-resource">
                <div className="flex flex-wrap items-center gap-2">
                  <span>{row.name}</span>
                  {shared ? (
                    <Badge
                      variant={used ? 'info' : 'neutral'}
                      data-testid="shareable-badge"
                    >
                      {sharedLabel(holder, used)}
                    </Badge>
                  ) : holder ? (
                    <Badge variant="neutral">{heldLabel(holder)}</Badge>
                  ) : isAuto(row.uuid) ? (
                    <Badge variant="info">{translate('Auto')}</Badge>
                  ) : null}
                </div>
                {isChecked(row.uuid) && containerKind && (
                  <FormText data-testid="container-note">
                    {describeContainer(row.name, containerKind)}{' '}
                    {translate(
                      'It is not suggested as a component; the next step offers to keep it as one.',
                    )}
                  </FormText>
                )}
              </div>
            );
          },
        },
        {
          title: translate('Type'),
          render: ({ row }) => getKindTitle(getResourceKind(row)),
        },
        showProject && {
          title: translate('Project'),
          render: ({ row }) => renderFieldOrDash(row.project_name),
        },
        {
          title: translate('Details'),
          render: ({ row }) => renderFieldOrDash(row.details),
        },
        {
          title: translate('State'),
          render: ({ row }) => renderFieldOrDash(row.state),
        },
      ].filter(Boolean) as Column<PickerRow>[],
    [held, showProject, isAuto, isChecked, isReferenced, infosystemUuid],
  );

  const free = (list: Resource[]) => list.filter((row) => !isHeld(row));

  return (
    <Table<PickerRow>
      {...tableProps}
      columns={columns}
      verboseName={translate('resources')}
      hideTitle
      hasQuery
      filters={
        <InfosystemDiscoverResourcesFilter
          organizationUuid={organizationUuid}
        />
      }
      tableActions={
        heldCount > 0 ? (
          <Switch
            label={translate(
              'Show resources already in an infosystem ({count})',
              { count: heldCount },
            )}
            checked={showHeld}
            onCheckedChange={setShowHeld}
          />
        ) : null
      }
      showPageSizeSelector
      emptyMessage={
        !showHeld && heldCount === resources.length
          ? translate('Every resource here is already in an infosystem.')
          : undefined
      }
      enableMultiSelect
      // The wizard keeps the choice, with the resources that come with a
      // chosen one, so the table shows it rather than storing its own.
      selectedRows={rows.filter((row) => {
        const holder = shareable(row);
        return holder ? isReferenced(holder) : isChecked(row.uuid);
      })}
      selectRow={(row: PickerRow) => {
        const holder = shareable(row);
        if (holder) onToggleReference(holder, !isReferenced(holder));
        else if (!isHeld(row)) onToggle(row, !isChecked(row.uuid));
      }}
      selectAllRows={(pageRows: PickerRow[]) => {
        const choosable = free(pageRows);
        onToggleMany(choosable, !choosable.every((row) => isChecked(row.uuid)));
      }}
    />
  );
};
