import { FC } from 'react';
import type {
  ContainerResource,
  HeldResource,
  Resource,
} from 'waldur-js-client';

import { normalizeUuid } from 'waldur-api-client';
import { AlertItem, NoResult } from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import {
  canShareHere,
  getKindTitle,
  getResourceKind,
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
  const autoUuids = new Set(
    auto.map((resource) => normalizeUuid(resource.uuid)),
  );
  // A resource another infosystem of the organization holds: choosing it
  // uses that infosystem's component here, rather than the resource.
  const references = draft.references || [];
  const chosenReferences = new Set(references.map(normalizeUuid));
  const isReferenced = (row: HeldResource) =>
    Boolean(row.component_uuid) &&
    chosenReferences.has(normalizeUuid(row.component_uuid));
  const shareableHolder = (resource: Resource) => {
    const holder = held.get(normalizeUuid(resource.uuid));
    return canShareHere(holder, draft.infosystemUuid) ? holder : undefined;
  };

  // What the table shows as chosen: the resources chosen by hand and those
  // that came with them, and those whose component is shared here.
  const chosen = new Set<string>([
    ...manual.map((resource) => normalizeUuid(resource.uuid)),
    ...autoUuids,
    ...(resources || [])
      .filter((resource) => {
        const holder = shareableHolder(resource);
        return holder && isReferenced(holder);
      })
      .map((resource) => normalizeUuid(resource.uuid)),
  ]);

  const onSelectionChange = (
    added: Resource[],
    removed: Resource[],
    remaining: number,
  ) => {
    let selected = draft.selected;
    let excluded = draft.excluded;
    let nextReferences = references;
    if (!remaining) {
      // The table's selection was cleared: start over.
      selected = [];
      excluded = [];
      nextReferences = [];
    } else {
      const has = (list: string[], uuid: string) =>
        list.some((item) => normalizeUuid(item) === normalizeUuid(uuid));
      const without = (list: string[], uuid: string) =>
        list.filter((item) => normalizeUuid(item) !== normalizeUuid(uuid));
      for (const resource of added) {
        const holder = shareableHolder(resource);
        if (holder) {
          nextReferences = [
            ...without(nextReferences, holder.component_uuid),
            normalizeUuid(holder.component_uuid),
          ];
        } else if (has(excluded, resource.uuid)) {
          // A companion of a chosen machine, taken back.
          excluded = without(excluded, resource.uuid);
        } else if (!has(selected, resource.uuid)) {
          selected = [...selected, resource.uuid];
        }
      }
      for (const resource of removed) {
        const holder = shareableHolder(resource);
        if (holder) {
          nextReferences = without(nextReferences, holder.component_uuid);
        } else {
          selected = without(selected, resource.uuid);
          if (autoUuids.has(normalizeUuid(resource.uuid))) {
            // Taking out a companion of a chosen machine is remembered.
            excluded = [...without(excluded, resource.uuid), resource.uuid];
          }
        }
      }
    }
    onChange({
      ...draft,
      selected,
      excluded,
      references: nextReferences,
      components:
        nextReferences === references
          ? draft.components
          : syncReferences(
              draft.components,
              nextReferences,
              held,
              draft.takenNames,
              draft.infosystemUuid,
            ),
    });
  };

  const autoVolumes = auto.filter(
    (resource) => getResourceKind(resource) === 'volume',
  ).length;
  const chosenResources = [...manual, ...auto];
  const counts = RESOURCE_KINDS.map((kind) => ({
    kind,
    count: chosenResources.filter(
      (resource) => getResourceKind(resource) === kind,
    ).length,
  })).filter(({ count }) => count);
  const summary = [
    ...counts.map(({ kind, count }) => `${getKindTitle(kind)}: ${count}`),
    references.length === 1
      ? translate('1 component shared from another infosystem')
      : references.length
        ? translate('{count} components shared from other infosystems', {
            count: references.length,
          })
        : '',
  ]
    .filter(Boolean)
    .join(' · ');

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
        infosystemUuid={draft.infosystemUuid}
        chosen={chosen}
        isAuto={(uuid) => autoUuids.has(normalizeUuid(uuid))}
        isReferenced={isReferenced}
        onSelectionChange={onSelectionChange}
        summary={
          summary ? (
            <span
              className="flex items-center text-sm text-tertiary"
              data-testid="scope-selected"
            >
              {summary}
            </span>
          ) : undefined
        }
      />
    </div>
  );
};
