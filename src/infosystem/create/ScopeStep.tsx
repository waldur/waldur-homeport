import { XIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import type {
  ContainerResource,
  HeldResource,
  Resource,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormField,
  FormLabel,
  FormText,
  NativeSelect,
  NoResult,
} from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import { formatResourceCount } from '../plural';

import {
  getKindTitle,
  getResourceKind,
  normalizeUuid,
  RESOURCE_KINDS,
  WizardDraft,
} from './model';
import { ResourcePicker } from './ResourcePicker';

interface NamedRef {
  uuid: string;
  name: string;
}

export interface ScopeStepProps {
  draft: WizardDraft;
  onChange(draft: WizardDraft): void;
  /**
   * The organization's projects, for an infosystem of the whole
   * organization: its resources are picked one project at a time. Left out
   * for an infosystem of one project.
   */
  projects?: NamedRef[];
  resources?: Resource[];
  resourcesLoading: boolean;
  resourcesErred: boolean;
  reloadResources(): void;
  held: Map<string, HeldResource>;
  /** The project's tenants and clusters no infosystem holds. */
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
  projects,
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

  return (
    <div className="flex flex-col gap-5">
      {projects && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-x-5 gap-y-3">
          <FormField controlId="infosystem-project">
            <FormLabel required>{translate('Project')}</FormLabel>
            <NativeSelect
              id="infosystem-project"
              value={draft.projectUuid || ''}
              disabled={!draft.customerUuid}
              onChange={(event) => {
                const project = projects?.find(
                  (item) => item.uuid === event.target.value,
                );
                onChange({
                  ...draft,
                  projectUuid: project?.uuid,
                  projectName: project?.name,
                  selected: [],
                  excluded: [],
                });
              }}
            >
              <option value="">{translate('Select a project')}</option>
              {(projects || []).map((item) => (
                <option key={item.uuid} value={item.uuid}>
                  {item.name}
                </option>
              ))}
            </NativeSelect>
            <FormText>
              {translate(
                'The infosystem spans the organization: its resources are listed by project.',
              )}
            </FormText>
          </FormField>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <Card bordered className="md:col-span-8">
          <CardHeader>
            <CardTitle>{translate('Available resources')}</CardTitle>
          </CardHeader>
          <CardContent>
            {!draft.projectUuid ? (
              <NoResult
                title={translate('Choose a project')}
                message={translate(
                  'Its resources are listed here, to pick the ones that make up the infosystem.',
                )}
                noAction
              />
            ) : resourcesLoading ? (
              <LoadingSpinner />
            ) : resourcesErred ? (
              <LoadingErred
                loadData={reloadResources}
                message={translate('Unable to load the resources.')}
              />
            ) : !resources?.length ? (
              <NoResult
                title={translate('No resources')}
                message={translate('The project has no resources yet.')}
                noAction
              />
            ) : (
              <div className="flex flex-col gap-5">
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
                  resources={resources}
                  held={held}
                  containers={containers}
                  isChecked={isChecked}
                  isAuto={(uuid) => autoUuids.has(normalizeUuid(uuid))}
                  onToggle={setChecked}
                  onToggleMany={setGroup}
                />
              </div>
            )}
          </CardContent>
        </Card>

        <Card bordered className="md:col-span-4 md:sticky md:top-4">
          <CardHeader>
            <CardTitle>
              {draft.name.trim()
                ? translate('Selected for {name}', { name: draft.name.trim() })
                : translate('Selected')}
            </CardTitle>
          </CardHeader>
          <CardContent data-testid="scope-selected">
            <p className="text-sm text-tertiary mb-3">
              {chosen.length
                ? [
                    formatResourceCount(chosen.length),
                    ...counts.map(
                      ({ kind, count }) => `${getKindTitle(kind)}: ${count}`,
                    ),
                  ].join(' · ')
                : translate('Nothing selected yet.')}
            </p>
            <ul className="mb-0 flex flex-col gap-1">
              {chosen.map((resource) => {
                const isAuto = autoUuids.has(normalizeUuid(resource.uuid));
                return (
                  <li
                    key={resource.uuid}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="truncate">
                      {resource.name}{' '}
                      {isAuto && (
                        <Badge variant="info">{translate('Auto')}</Badge>
                      )}
                    </span>
                    <BaseButton
                      variant="text-secondary"
                      size="sm"
                      iconNode={<XIcon weight="bold" />}
                      tooltip={translate('Remove {name}', {
                        name: resource.name,
                      })}
                      onClick={() => setChecked(resource, false)}
                    />
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
