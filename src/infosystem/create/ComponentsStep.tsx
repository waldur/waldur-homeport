import {
  ArrowsMergeIcon,
  ArrowsSplitIcon,
  PlusIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { FC, useState } from 'react';
import type {
  ComponentRoleEnum,
  ContainerResource,
  Resource,
} from 'waldur-js-client';

import { normalizeUuid } from 'waldur-api-client';
import {
  AlertItem,
  Badge,
  BaseButton,
  Card,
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
import { getRoleOptions } from '../utils';

import {
  describeContainer,
  describeReference,
  describeSelector,
  DraftComponent,
  getComponentNameErrors,
  getContainerKind,
  getResourceContext,
  keepContainer,
  mergeComponents,
  splitComponent,
  WizardDraft,
} from './model';

const SAVED_REASON = () =>
  translate(
    'Saved in the draft already: change its resources on the infosystem’s Components page.',
  );

const ComponentCard: FC<{
  component: DraftComponent;
  /** Where its resources live: "in tenant analytics". */
  context?: string;
  picked: boolean;
  error?: string;
  onPick(picked: boolean): void;
  onChange(component: DraftComponent): void;
  onSplit(): void;
  onRemove(): void;
}> = ({
  component,
  context,
  picked,
  error,
  onPick,
  onChange,
  onSplit,
  onRemove,
}) => {
  const saved = Boolean(component.uuid);
  const nameId = `component-name-${component.key}`;
  return (
    <Card bordered asChild>
      <li className="p-4 gap-3" data-testid="draft-component">
        <div className="flex items-start justify-between gap-3">
          {component.reference ? (
            // Owned by another infosystem: it is neither merged nor split.
            <div className="flex flex-col gap-1" data-testid="draft-reference">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{translate('Shared')}</Badge>
                <span className="font-medium">
                  {describeReference(component.reference)}
                </span>
              </div>
              <span className="text-sm text-tertiary">
                {translate(
                  'Its resources stay with the infosystem that owns it: nothing is bound here, and it costs nothing here.',
                )}
              </span>
            </div>
          ) : (
            <Checkbox
              checked={picked}
              disabled={saved}
              onCheckedChange={onPick}
              aria-label={translate('Pick {name} to merge', {
                name: component.name,
              })}
              label={describeSelector(component)}
              description={[
                formatResourceCount(component.resources.length),
                context,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          )}
          <div className="flex gap-1">
            {!component.reference && (
              <BaseButton
                variant="tertiary"
                size="sm"
                iconNode={<ArrowsSplitIcon weight="bold" />}
                label={translate('Split')}
                disabled={saved || component.resources.length < 2}
                disabledReason={
                  saved
                    ? SAVED_REASON()
                    : translate('It has one resource: nothing to split.')
                }
                onClick={onSplit}
              />
            )}
            <BaseButton
              variant="text-danger"
              size="sm"
              iconNode={<TrashIcon weight="bold" />}
              tooltip={translate('Remove component')}
              disabled={saved}
              disabledReason={SAVED_REASON()}
              onClick={onRemove}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
          <FormField controlId={nameId}>
            <FormLabel required>{translate('Component name')}</FormLabel>
            <Input
              id={nameId}
              value={component.name}
              aria-invalid={Boolean(error)}
              onChange={(event) =>
                onChange({ ...component, name: event.target.value })
              }
            />
            {error && <FormText className="text-danger">{error}</FormText>}
          </FormField>
          <FormField controlId={`${nameId}-role`}>
            <FormLabel>{translate('Role')}</FormLabel>
            <NativeSelect
              id={`${nameId}-role`}
              value={component.role}
              onChange={(event) =>
                onChange({
                  ...component,
                  role: event.target.value as ComponentRoleEnum,
                })
              }
            >
              {getRoleOptions().map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </div>
        <p className="mb-0 text-sm text-tertiary">
          {component.resources.map((resource) => resource.name).join(', ')}
        </p>
      </li>
    </Card>
  );
};

export const ComponentsStep: FC<{
  draft: WizardDraft;
  onChange(draft: WizardDraft): void;
  loading: boolean;
  erred: boolean;
  reload(): void;
  resources?: Resource[];
  containers?: ContainerResource[];
}> = ({
  draft,
  onChange,
  loading,
  erred,
  reload,
  resources = [],
  containers,
}) => {
  const [picked, setPicked] = useState<string[]>([]);
  if (loading) return <LoadingSpinner />;
  if (erred)
    return (
      <LoadingErred
        loadData={reload}
        message={translate('Unable to suggest components.')}
      />
    );
  const errors = getComponentNameErrors(draft.components, draft.takenNames);
  const setComponents = (components: DraftComponent[]) =>
    onChange({ ...draft, components });
  const byUuid = new Map(
    resources.map((resource) => [normalizeUuid(resource.uuid), resource]),
  );
  const contextOf = (component: DraftComponent) => {
    const places = new Set(
      component.resources
        .map((item) => byUuid.get(normalizeUuid(item.uuid)))
        .filter(Boolean)
        .map((resource) => getResourceContext(resource, resources, containers))
        .filter(Boolean),
    );
    return [...places].join(', ') || undefined;
  };
  // The chosen tenants and clusters no component holds.
  const held = new Set(
    draft.components.flatMap((component) =>
      component.resources.map((item) => normalizeUuid(item.uuid)),
    ),
  );
  const unkept = (draft.containers || []).filter(
    (container) => !held.has(normalizeUuid(container.uuid)),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="mb-0 text-tertiary">
          {translate(
            'The selection, grouped into components by offering and name. Rename them, change their role, merge or split them.',
          )}
        </p>
        <BaseButton
          variant="secondary"
          iconNode={<ArrowsMergeIcon weight="bold" />}
          label={translate('Merge selected ({count})', {
            count: picked.length,
          })}
          disabled={picked.length < 2}
          disabledReason={translate('Pick two or more components to merge.')}
          onClick={() => {
            setComponents(mergeComponents(draft.components, picked));
            setPicked([]);
          }}
        />
      </div>
      {unkept.map((container) => (
        <AlertItem
          key={container.uuid}
          type="floating"
          variant="info"
          iconSize="sm"
          title={describeContainer(
            container.name,
            getContainerKind(container.offering_type) || 'tenant',
          )}
          body={translate(
            'What runs in it is grouped into components instead. Keep it as a component bound by hand only if the infosystem needs it as one.',
          )}
          actions={
            <BaseButton
              variant="secondary"
              size="sm"
              iconNode={<PlusIcon weight="bold" />}
              label={translate('Keep as a component')}
              aria-label={translate('Keep {name} as a component', {
                name: container.name,
              })}
              onClick={() =>
                setComponents(keepContainer(draft.components, container))
              }
            />
          }
          data-testid="container-message"
        />
      ))}
      {draft.components.length ? (
        <ul className="mb-0 flex flex-col gap-3">
          {draft.components.map((component) => (
            <ComponentCard
              key={component.key}
              component={component}
              context={contextOf(component)}
              picked={picked.includes(component.key)}
              error={errors[component.key]}
              onPick={(on) =>
                setPicked((keys) =>
                  on
                    ? [...keys, component.key]
                    : keys.filter((key) => key !== component.key),
                )
              }
              onChange={(changed) =>
                setComponents(
                  draft.components.map((item) =>
                    item.key === changed.key ? changed : item,
                  ),
                )
              }
              onSplit={() =>
                setComponents(splitComponent(draft.components, component.key))
              }
              onRemove={() =>
                onChange({
                  ...draft,
                  components: draft.components.filter(
                    (item) => item.key !== component.key,
                  ),
                  // A shared one is no longer chosen on the first step either.
                  references: component.reference
                    ? (draft.references || []).filter(
                        (uuid) =>
                          normalizeUuid(uuid) !==
                          normalizeUuid(component.reference.componentUuid),
                      )
                    : draft.references,
                })
              }
            />
          ))}
        </ul>
      ) : (
        <NoResult
          title={translate('No components')}
          message={translate(
            'Nothing is selected, so there is nothing to group. Go back to pick resources.',
          )}
          noAction
        />
      )}
    </div>
  );
};
