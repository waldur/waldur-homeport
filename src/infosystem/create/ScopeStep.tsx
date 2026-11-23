import { FC } from 'react';
import type {
  ContainerResource,
  HeldResource,
  Resource,
} from 'waldur-js-client';

import { AlertItem, BaseButton, NoResult } from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import { formatResourceCount } from '../plural';

import {
  getKindTitle,
  getResourceKind,
  normalizeUuid,
  RESOURCE_KINDS,
  syncReferences,
  WizardDraft,
} from './model';
import { ResourcePicker } from './ResourcePicker';

export interface ScopeStepProps {
  draft: WizardDraft;
  onChange(draft: WizardDraft): void;
  /** The infosystem spans its organization: resources of every project. */
  wholeOrganization: boolean;
  resources?: Resource[];
  resourcesLoading: boolean;
  resourcesErred: boolean;
  reloadResources(): void;
  held: Map<string, HeldResource>;
  /** The tenants and clusters no infosystem holds. */
  containers?: ContainerResource[];
  manual: Resource[];
  auto: Resource[];
}

const toggle = (list: string[], uuid: string, on: boolean) =>
  on
    ? [...list.filter((item) => item !== uuid), uuid]
    : list.filter((item) => item !== uuid);

export const ScopeStep: FC<ScopeStepProps> = ({
  draft,
  onChange,
  wholeOrganization,
  resources,
  resourcesLoading,
  resourcesErred,
  reloadResources,
  held,
  containers,
  manual,
  auto,
}) => {
  const selected = new Set(draft.selected.map(normalizeUuid));
  const autoUuids = new Set(
    auto.map((resource) => normalizeUuid(resource.uuid)),
  );
  const isChecked = (uuid: string) =>
    selected.has(normalizeUuid(uuid)) || autoUuids.has(normalizeUuid(uuid));

  const setChecked = (resource: Resource, checked: boolean) => {
    const uuid = resource.uuid;
    if (autoUuids.has(normalizeUuid(uuid)) || draft.excluded.includes(uuid)) {
      // A companion of a chosen machine: taking it out is remembered.
      onChange({
        ...draft,
        excluded: toggle(draft.excluded, uuid, !checked),
        selected: checked
          ? draft.selected
          : toggle(draft.selected, uuid, false),
      });
      return;
    }
    onChange({ ...draft, selected: toggle(draft.selected, uuid, checked) });
  };

  // A resource another infosystem of the organization holds: choosing it
  // uses that infosystem's component here, rather than the resource.
  const references = draft.references || [];
  const chosenReferences = new Set(references.map(normalizeUuid));
  const isReferenced = (row: HeldResource) =>
    Boolean(row.component_uuid) &&
    chosenReferences.has(normalizeUuid(row.component_uuid));
  const setReferenced = (row: HeldResource, on: boolean) => {
    const uuid = normalizeUuid(row.component_uuid);
    const next = on
      ? [...references.filter((item) => normalizeUuid(item) !== uuid), uuid]
      : references.filter((item) => normalizeUuid(item) !== uuid);
    onChange({
      ...draft,
      references: next,
      components: syncReferences(
        draft.components,
        next,
        held,
        draft.takenNames,
        draft.infosystemUuid,
      ),
    });
  };

  const setGroup = (members: Resource[], checked: boolean) => {
    const free = members
      .filter((resource) => !held.has(normalizeUuid(resource.uuid)))
      .map((resource) => resource.uuid);
    onChange({
      ...draft,
      selected: checked
        ? [...new Set([...draft.selected, ...free])]
        : draft.selected.filter((uuid) => !free.includes(uuid)),
      excluded: checked
        ? draft.excluded.filter((uuid) => !free.includes(uuid))
        : draft.excluded,
    });
  };

  const autoVolumes = auto.filter(
    (resource) => getResourceKind(resource) === 'volume',
  ).length;
  const chosen = [...manual, ...auto];
  const counts = RESOURCE_KINDS.map((kind) => ({
    kind,
    count: chosen.filter((resource) => getResourceKind(resource) === kind)
      .length,
  })).filter(({ count }) => count);

  return resourcesLoading ? (
    <LoadingSpinner />
  ) : resourcesErred ? (
    <LoadingErred
      loadData={reloadResources}
      message={translate('Unable to load the resources.')}
    />
  ) : !resources?.length ? (
    <NoResult
      title={translate('No resources')}
      message={
        wholeOrganization
          ? translate('The organization has no resources yet.')
          : translate('The project has no resources yet.')
      }
      noAction
    />
  ) : (
    <div className="flex flex-col gap-3">
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-1"
        data-testid="scope-selected"
      >
        {(chosen.length > 0 || !references.length) && (
          <span className="font-semibold">
            {chosen.length
              ? translate('{count} selected', {
                  count: formatResourceCount(chosen.length),
                })
              : translate('Nothing selected yet.')}
          </span>
        )}
        {counts.length > 0 && (
          <span className="text-sm text-tertiary">
            {counts
              .map(({ kind, count }) => `${getKindTitle(kind)}: ${count}`)
              .join(' · ')}
          </span>
        )}
        {references.length > 0 && (
          <span
            className={
              chosen.length ? 'text-sm text-tertiary' : 'font-semibold'
            }
            data-testid="scope-shared"
          >
            {references.length === 1
              ? translate('1 component shared from another infosystem')
              : translate('{count} components shared from other infosystems', {
                  count: references.length,
                })}
          </span>
        )}
        {(chosen.length > 0 || references.length > 0) && (
          <BaseButton
            variant="text-primary"
            size="sm"
            label={translate('Clear selection')}
            onClick={() =>
              onChange({
                ...draft,
                selected: [],
                excluded: [],
                references: [],
                components: syncReferences(
                  draft.components,
                  [],
                  held,
                  draft.takenNames,
                  draft.infosystemUuid,
                ),
              })
            }
          />
        )}
      </div>
      {autoVolumes > 0 && (
        <AlertItem
          variant="info"
          iconSize="sm"
          title={
            autoVolumes === 1
              ? translate(
                  '1 volume attached to selected VMs was added automatically.',
                )
              : translate(
                  '{count} volumes attached to selected VMs were added automatically.',
                  { count: autoVolumes },
                )
          }
        />
      )}
      <ResourcePicker
        tableId={`InfosystemDiscoverResources-${draft.infosystemUuid}`}
        organizationUuid={draft.customerUuid}
        resources={resources}
        showProject={wholeOrganization}
        held={held}
        containers={containers}
        isChecked={isChecked}
        isAuto={(uuid) => autoUuids.has(normalizeUuid(uuid))}
        infosystemUuid={draft.infosystemUuid}
        isReferenced={isReferenced}
        onToggleReference={setReferenced}
        onToggle={setChecked}
        onToggleMany={setGroup}
      />
    </div>
  );
};
