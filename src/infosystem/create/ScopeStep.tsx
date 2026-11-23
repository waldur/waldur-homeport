import { XIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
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
  Checkbox,
  FormField,
  FormLabel,
  FormText,
  Input,
  NativeSelect,
  NoResult,
} from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import { formatResourceCount } from '../plural';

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
  WizardDraft,
} from './model';

interface NamedRef {
  uuid: string;
  name: string;
}

export interface ScopeStepProps {
  draft: WizardDraft;
  onChange(draft: WizardDraft): void;
  organizations?: NamedRef[];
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

const heldLabel = (row: HeldResource) =>
  row.infosystem_name
    ? translate('In {name}', { name: row.infosystem_name })
    : translate('In another infosystem');

const ResourceRow: FC<{
  resource: Resource;
  context?: string;
  held?: HeldResource;
  checked: boolean;
  auto: boolean;
  onToggle(checked: boolean): void;
}> = ({ resource, context, held, checked, auto, onToggle }) => {
  const containerKind = getContainerKind(resource.offering_type);
  return (
    <li className="flex flex-col gap-1 py-2" data-testid="scope-resource">
      <div className="flex items-start justify-between gap-3">
        <Checkbox
          checked={checked}
          disabled={Boolean(held)}
          onCheckedChange={onToggle}
          label={resource.name}
          description={[resource.state, context, ...getResourceFacts(resource)]
            .filter(Boolean)
            .join(' · ')}
          tooltip={
            held ? translate('Already part of another infosystem.') : undefined
          }
        />
        {held ? (
          <Badge variant="neutral">{heldLabel(held)}</Badge>
        ) : auto ? (
          <Badge variant="info">{translate('Auto')}</Badge>
        ) : null}
      </div>
      {checked && containerKind && (
        <FormText className="ms-7" data-testid="container-note">
          {describeContainer(resource.name, containerKind)}{' '}
          {translate(
            'It is not suggested as a component; the next step offers to keep it as one.',
          )}
        </FormText>
      )}
    </li>
  );
};

export const ScopeStep: FC<ScopeStepProps> = ({
  draft,
  onChange,
  organizations,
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
  const groups = useMemo(() => {
    const byKind = new Map<ResourceKind, Resource[]>();
    for (const resource of resources || []) {
      const kind = getResourceKind(resource);
      byKind.set(kind, [...(byKind.get(kind) || []), resource]);
    }
    return RESOURCE_KINDS.filter((kind) => byKind.has(kind)).map((kind) => ({
      kind,
      resources: byKind.get(kind),
    }));
  }, [resources]);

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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-5 gap-y-3">
        <FormField controlId="infosystem-name">
          <FormLabel required>{translate('Infosystem name')}</FormLabel>
          <Input
            id="infosystem-name"
            value={draft.name}
            autoFocus
            placeholder={translate('e.g. Population register')}
            onChange={(event) =>
              onChange({ ...draft, name: event.target.value })
            }
          />
        </FormField>
        {organizations && (
          <FormField controlId="infosystem-organization">
            <FormLabel required>{translate('Organization')}</FormLabel>
            <NativeSelect
              id="infosystem-organization"
              value={draft.customerUuid || ''}
              onChange={(event) => {
                const organization = organizations.find(
                  (item) => item.uuid === event.target.value,
                );
                onChange({
                  ...draft,
                  customerUuid: organization?.uuid,
                  customerName: organization?.name,
                  projectUuid: undefined,
                  projectName: undefined,
                  selected: [],
                  excluded: [],
                });
              }}
            >
              <option value="">{translate('Select an organization')}</option>
              {organizations.map((item) => (
                <option key={item.uuid} value={item.uuid}>
                  {item.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        )}
        <FormField controlId="infosystem-project">
          <FormLabel required>{translate('Project')}</FormLabel>
          <NativeSelect
            id="infosystem-project"
            value={draft.projectUuid || ''}
            disabled={!draft.customerUuid || !projects}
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
            {translate('The infosystem is limited to this project.')}
          </FormText>
        </FormField>
      </div>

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
            ) : !groups.length ? (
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
                {groups.map(({ kind, resources: members }) => {
                  const free = members.filter(
                    (resource) => !held.has(normalizeUuid(resource.uuid)),
                  );
                  const all =
                    free.length > 0 &&
                    free.every((resource) => isChecked(resource.uuid));
                  const some = free.some((resource) =>
                    isChecked(resource.uuid),
                  );
                  return (
                    <section key={kind} data-testid={`scope-group-${kind}`}>
                      <Checkbox
                        checked={all}
                        indeterminate={!all && some}
                        disabled={!free.length}
                        onCheckedChange={(checked) =>
                          setGroup(members, checked)
                        }
                        label={
                          <span className="font-semibold">
                            {getKindTitle(kind)} ({members.length})
                          </span>
                        }
                      />
                      {kind === 'kubernetes' && (
                        <FormText>
                          {translate(
                            'Clusters as a whole: their namespaces and workloads are not listed here.',
                          )}
                        </FormText>
                      )}
                      <ul className="ms-7 mb-0 divide-y divide-[var(--border-secondary)]">
                        {members.map((resource) => (
                          <ResourceRow
                            key={resource.uuid}
                            resource={resource}
                            context={getResourceContext(
                              resource,
                              resources || [],
                              containers,
                            )}
                            held={held.get(normalizeUuid(resource.uuid))}
                            checked={isChecked(resource.uuid)}
                            auto={autoUuids.has(normalizeUuid(resource.uuid))}
                            onToggle={(checked) =>
                              setChecked(resource, checked)
                            }
                          />
                        ))}
                      </ul>
                    </section>
                  );
                })}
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
