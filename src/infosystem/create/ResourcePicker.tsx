import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { FC, useEffect, useMemo, useState } from 'react';
import type {
  ContainerResource,
  HeldResource,
  Resource,
} from 'waldur-js-client';

import {
  Badge,
  Checkbox,
  FormText,
  Input,
  InputGroup,
  NativeSelect,
  NoResult,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TablePagination,
  TableRow,
} from 'waldur-ui';

import { translate } from '@/i18n';

import {
  describeContainer,
  getContainerKind,
  getKindTitle,
  getResourceContext,
  getResourceFacts,
  getResourceKind,
  normalizeUuid,
  RESOURCE_KINDS,
  ResourceKind,
} from './model';

const PAGE_SIZE = 10;

const heldLabel = (row: HeldResource) =>
  row.infosystem_name
    ? translate('In {name}', { name: row.infosystem_name })
    : translate('In another infosystem');

export interface ResourcePickerProps {
  resources: Resource[];
  held: Map<string, HeldResource>;
  containers?: ContainerResource[];
  isChecked(uuid: string): boolean;
  isAuto(uuid: string): boolean;
  onToggle(resource: Resource, checked: boolean): void;
  /** Chooses, or leaves out, every one of the resources at once. */
  onToggleMany(resources: Resource[], checked: boolean): void;
}

/**
 * The project's resources as a table to pick from: searched by name or
 * address, narrowed to one type, a page at a time, so that a project with
 * hundreds of them stays usable. Those another component holds are left out
 * unless asked for, and cannot be chosen.
 */
export const ResourcePicker: FC<ResourcePickerProps> = ({
  resources,
  held,
  containers,
  isChecked,
  isAuto,
  onToggle,
  onToggleMany,
}) => {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<ResourceKind | ''>('');
  const [showHeld, setShowHeld] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);

  const isHeld = (resource: Resource) => held.has(normalizeUuid(resource.uuid));
  const heldCount = resources.filter(isHeld).length;

  const rows = useMemo(
    () =>
      resources.map((resource) => ({
        resource,
        kind: getResourceKind(resource),
        context: getResourceContext(resource, resources, containers),
        facts: getResourceFacts(resource),
      })),
    [resources, containers],
  );

  const kindCounts = useMemo(() => {
    const counts = new Map<ResourceKind, number>();
    rows
      .filter((row) => showHeld || !isHeld(row.resource))
      .forEach((row) => counts.set(row.kind, (counts.get(row.kind) || 0) + 1));
    return RESOURCE_KINDS.filter((k) => counts.has(k)).map((k) => ({
      kind: k,
      count: counts.get(k),
    }));
  }, [rows, showHeld, held]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (showHeld || !isHeld(row.resource)) &&
        (!kind || row.kind === kind) &&
        (!needle ||
          [row.resource.name, row.context, ...row.facts]
            .join(' ')
            .toLowerCase()
            .includes(needle)),
    );
  }, [rows, query, kind, showHeld, held]);

  // Back to the first page whenever what is shown changes.
  useEffect(() => setPage(1), [query, kind, showHeld]);

  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const free = filtered
    .map((row) => row.resource)
    .filter((resource) => !isHeld(resource));
  const allChosen =
    free.length > 0 && free.every((resource) => isChecked(resource.uuid));
  const someChosen = free.some((resource) => isChecked(resource.uuid));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <InputGroup
          className="min-w-60 flex-1"
          start={<MagnifyingGlassIcon weight="bold" />}
        >
          <Input
            type="search"
            value={query}
            aria-label={translate('Search resources')}
            placeholder={translate('Search by name or address')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </InputGroup>
        <NativeSelect
          fit
          value={kind}
          aria-label={translate('Type')}
          onChange={(event) => setKind(event.target.value as ResourceKind)}
        >
          <option value="">{translate('All types')}</option>
          {kindCounts.map(({ kind: k, count }) => (
            <option key={k} value={k}>
              {translate('{type} ({count})', {
                type: getKindTitle(k),
                count,
              })}
            </option>
          ))}
        </NativeSelect>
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

      {!filtered.length ? (
        <NoResult
          title={
            rows.length === heldCount && !showHeld
              ? translate('Nothing left to add')
              : translate('No matching resources')
          }
          message={
            rows.length === heldCount && !showHeld
              ? translate(
                  'Every resource of the project is already in an infosystem.',
                )
              : translate('Change the search or the type.')
          }
          noAction
        />
      ) : (
        <>
          <Table density="compact" data-testid="scope-resources">
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    checked={allChosen}
                    indeterminate={!allChosen && someChosen}
                    disabled={!free.length}
                    aria-label={translate('Choose all {count} shown', {
                      count: free.length,
                    })}
                    onCheckedChange={(checked) => onToggleMany(free, checked)}
                  />
                </TableHead>
                <TableHead>{translate('Name')}</TableHead>
                <TableHead>{translate('Type')}</TableHead>
                <TableHead>{translate('Details')}</TableHead>
                <TableHead>{translate('State')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map(({ resource, kind: k, context, facts }) => {
                const holder = held.get(normalizeUuid(resource.uuid));
                const checked = isChecked(resource.uuid);
                const containerKind = getContainerKind(resource.offering_type);
                return (
                  <TableRow key={resource.uuid} data-testid="scope-resource">
                    <TableCell>
                      <Checkbox
                        checked={checked}
                        disabled={Boolean(holder)}
                        aria-label={resource.name}
                        tooltip={
                          holder
                            ? translate('Already part of an infosystem.')
                            : undefined
                        }
                        onCheckedChange={(value) => onToggle(resource, value)}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{resource.name}</span>
                        {holder ? (
                          <Badge variant="neutral">{heldLabel(holder)}</Badge>
                        ) : isAuto(resource.uuid) ? (
                          <Badge variant="info">{translate('Auto')}</Badge>
                        ) : null}
                      </div>
                      {checked && containerKind && (
                        <FormText data-testid="container-note">
                          {describeContainer(resource.name, containerKind)}{' '}
                          {translate(
                            'It is not suggested as a component; the next step offers to keep it as one.',
                          )}
                        </FormText>
                      )}
                    </TableCell>
                    <TableCell>{getKindTitle(k)}</TableCell>
                    <TableCell className="text-sm text-tertiary">
                      {[context, ...facts].filter(Boolean).join(' · ')}
                    </TableCell>
                    <TableCell>{resource.state}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <TablePagination
            currentPage={page}
            pageSize={pageSize}
            resultCount={filtered.length}
            hasRows={pageRows.length > 0}
            showPageSizeSelector
            updatePageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            gotoPage={setPage}
          />
        </>
      )}
    </div>
  );
};
