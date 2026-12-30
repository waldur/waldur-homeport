import {
  FC,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  ContainerResource,
  HeldResource,
  Resource,
} from 'waldur-js-client';

import { normalizeUuid } from 'waldur-api-client';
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
} from './model';

const heldLabel = (row: HeldResource) =>
  row.environment_name
    ? translate('In {name}', { name: row.environment_name })
    : translate('In another infosystem');

/** The badge of a resource whose component can be shared here. */
const sharedLabel = (row: HeldResource, used: boolean) =>
  used
    ? translate('Shared: {component} from {infosystem}', {
        component: row.component_name,
        infosystem: row.environment_name,
      })
    : translate('Can be used from {infosystem}', {
        infosystem: row.environment_name,
      });

/** A resource as a row: what the search looks through, and its details. */
interface PickerRow extends Resource {
  search_text: string;
  details: string;
}

const keyOf = (uuids: Iterable<string>) => [...uuids].sort().join(',');

const matches = (values: string | string[] | undefined, value: string) =>
  !values ||
  (Array.isArray(values) ? values : [values])
    .map(normalizeUuid)
    .includes(normalizeUuid(value));

export interface ResourcePickerProps {
  /** Names the table, so that its search, filters and choice are its own. */
  tableId: string;
  organizationUuid: string;
  resources: Resource[];
  /** An infosystem of the whole organization lists the project of each. */
  showProject: boolean;
  held: Map<string, HeldResource>;
  containers?: ContainerResource[];
  /** The infosystem discovered for: its own components are not shared. */
  infosystemUuid?: string;
  /**
   * The resources the wizard has chosen (normalized uuids), those that came
   * with a chosen machine and those whose component is shared here
   * included. The table's selection follows it.
   */
  chosen: Set<string>;
  isAuto(uuid: string): boolean;
  /** Whether the component holding the resource is used here already. */
  isReferenced(row: HeldResource): boolean;
  /**
   * What was chosen and left out in the table since the wizard's choice,
   * and how many rows stay chosen.
   */
  onSelectionChange(
    added: Resource[],
    removed: Resource[],
    remaining: number,
  ): void;
  /** What the choice amounts to, beside the count in the toolbar. */
  summary?: ReactNode;
}

/** The machine a volume is attached to, as its backend metadata names it. */
const attachedTo = (resource: Resource) =>
  normalizeUuid(
    (resource.backend_metadata as Record<string, unknown> | undefined)
      ?.instance_uuid,
  );

/**
 * The resources to discover components from, in the standard table: its
 * search, its filters (project, offering, category, state), its pages and
 * its selection, with the count of chosen rows and the clearing in its
 * toolbar. The rows are held in memory, so that those another component
 * holds can be left out until asked for; they cannot be chosen. Those
 * another infosystem of the organization holds, where the user may change
 * it, are always listed: choosing one uses its component here, shared,
 * rather than the resource.
 *
 * The wizard's draft stays the record of the choice: a choice in the table
 * is reported to it, and what it adds (the volumes of a chosen machine) is
 * selected in the table in turn.
 */
export const ResourcePicker: FC<ResourcePickerProps> = ({
  tableId,
  organizationUuid,
  resources,
  showProject,
  held,
  containers,
  infosystemUuid,
  chosen,
  isAuto,
  isReferenced,
  onSelectionChange,
  summary,
}) => {
  const [showHeld, setShowHeld] = useState(false);
  // Volumes come with the machines they are attached to, so the list starts
  // with what runs (machines, clusters, services) and shows volumes on request.
  const [showVolumes, setShowVolumes] = useState(false);
  const shareable = useCallback(
    (resource: Resource) => {
      const holder = held.get(normalizeUuid(resource.uuid));
      return canShareHere(holder, infosystemUuid) ? holder : undefined;
    },
    [held, infosystemUuid],
  );
  // Held, and not to be used here: such a row cannot be chosen.
  const isLocked = useCallback(
    (resource: Resource) =>
      held.has(normalizeUuid(resource.uuid)) && !shareable(resource),
    [held, shareable],
  );
  // Hidden until asked for: held resources whose component cannot be shared.
  const heldCount = resources.filter(isLocked).length;
  const isVolume = useCallback(
    (resource: Resource) => getResourceKind(resource) === 'volume',
    [],
  );
  const volumeCount = resources.filter(isVolume).length;
  // The machines chosen, by the scope a volume's metadata names.
  const chosenMachines = useMemo(
    () =>
      new Set(
        resources
          .filter((resource) => chosen.has(normalizeUuid(resource.uuid)))
          .map((resource) => normalizeUuid(resource.resource_uuid))
          .filter(Boolean),
      ),
    [resources, chosen],
  );

  const values = useFilterValues(InfosystemDiscoverResourcesFilterFormId);
  const filter = useMemo(
    () => selectInfosystemDiscoverResourcesFilter(values),
    [values],
  );

  const allRows = useMemo<PickerRow[]>(
    () =>
      resources.map((resource) => {
        const facts = getResourceFacts(resource);
        const context = getResourceContext(resource, resources, containers);
        const details = [context, ...facts].filter(Boolean).join(' · ');
        return {
          ...resource,
          details,
          search_text: [resource.name, details].join(' '),
        };
      }),
    [resources, containers],
  );
  const rowsByUuid = useMemo(
    () => new Map(allRows.map((row) => [normalizeUuid(row.uuid), row])),
    [allRows],
  );

  const rows = useMemo<PickerRow[]>(
    () =>
      allRows.filter(
        (row) =>
          (showHeld || !isLocked(row)) &&
          // A volume of a chosen machine stays listed, so what came with
          // the machine can be seen and taken out.
          (showVolumes ||
            !isVolume(row) ||
            chosen.has(normalizeUuid(row.uuid)) ||
            chosenMachines.has(attachedTo(row))) &&
          matches(filter.project_uuid, row.project_uuid) &&
          matches(filter.offering_uuid, row.offering_uuid) &&
          matches(filter.category_uuid, row.category_uuid) &&
          (!filter.state?.length ||
            (filter.state as string[]).includes(row.state)),
      ),
    [
      allRows,
      showHeld,
      isLocked,
      showVolumes,
      isVolume,
      chosen,
      chosenMachines,
      filter,
    ],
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

  const { selectRow } = tableProps;
  const selectedRows: PickerRow[] = tableProps.selectedRows || [];
  const selectedKey = keyOf(selectedRows.map((row) => normalizeUuid(row.uuid)));
  // Only what the table lists can be selected in it.
  const expected = useMemo(
    () => [...chosen].filter((uuid) => rowsByUuid.has(uuid)),
    [chosen, rowsByUuid],
  );
  const expectedKey = keyOf(expected);
  // The selection the table is being brought to, until it gets there.
  const syncTarget = useRef<string | null>(null);

  // The wizard's choice changed (a machine brought its volumes, or the
  // step opened again): select the same in the table.
  useEffect(() => {
    if (selectedKey === expectedKey) {
      syncTarget.current = null;
      return;
    }
    syncTarget.current = expectedKey;
    const want = new Set(expected);
    const have = new Set(selectedRows.map((row) => normalizeUuid(row.uuid)));
    expected
      .filter((uuid) => !have.has(uuid))
      .forEach((uuid) => selectRow(rowsByUuid.get(uuid)));
    selectedRows
      .filter((row) => !want.has(normalizeUuid(row.uuid)))
      .forEach((row) => selectRow(row));
  }, [expectedKey]);

  // A choice made in the table: tell the wizard.
  useEffect(() => {
    if (syncTarget.current !== null) {
      if (selectedKey === syncTarget.current) syncTarget.current = null;
      return;
    }
    if (selectedKey === expectedKey) return;
    const want = new Set(expected);
    const have = new Set(selectedRows.map((row) => normalizeUuid(row.uuid)));
    onSelectionChange(
      selectedRows.filter((row) => !want.has(normalizeUuid(row.uuid))),
      expected
        .filter((uuid) => !have.has(uuid))
        .map((uuid) => rowsByUuid.get(uuid)),
      selectedRows.length,
    );
  }, [selectedKey]);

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
                {chosen.has(normalizeUuid(row.uuid)) && containerKind && (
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
    [held, showProject, isAuto, chosen, isReferenced, infosystemUuid],
  );

  // The toolbar shows the count and the clearing; the summary goes beside.
  const SelectionSummary = useMemo(
    () => (summary ? () => <>{summary}</> : undefined),
    [summary],
  );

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
        heldCount > 0 || volumeCount > 0 ? (
          <div className="flex flex-wrap items-center gap-4">
            {volumeCount > 0 && (
              <Switch
                label={translate('Show volumes ({count})', {
                  count: volumeCount,
                })}
                tooltip={translate(
                  'Volumes attached to a chosen VM are added with it.',
                )}
                checked={showVolumes}
                onCheckedChange={setShowVolumes}
              />
            )}
            {heldCount > 0 && (
              <Switch
                label={translate(
                  'Show resources already in an infosystem ({count})',
                  { count: heldCount },
                )}
                checked={showHeld}
                onCheckedChange={setShowHeld}
              />
            )}
          </div>
        ) : null
      }
      showPageSizeSelector
      emptyMessage={
        !showHeld && heldCount === resources.length
          ? translate('Every resource here is already in an infosystem.')
          : undefined
      }
      enableMultiSelect
      multiSelectActions={SelectionSummary}
      // A resource another component holds is listed, not chosen.
      selectRow={(row: PickerRow) => {
        if (!isLocked(row)) selectRow(row);
      }}
      // Every choosable row of the page, or none of them: the choice on
      // other pages stays.
      selectAllRows={(pageRows: PickerRow[]) => {
        const choosable = pageRows.filter((row) => !isLocked(row));
        const have = new Set(
          selectedRows.map((row) => normalizeUuid(row.uuid)),
        );
        const all = choosable.every((row) => have.has(normalizeUuid(row.uuid)));
        choosable
          .filter((row) => all || !have.has(normalizeUuid(row.uuid)))
          .forEach((row) => selectRow(row));
      }}
    />
  );
};
