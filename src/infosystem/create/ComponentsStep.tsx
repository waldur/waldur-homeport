import {
  ArrowsMergeIcon,
  ArrowsSplitIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { FC, useState } from 'react';
import type { ComponentRoleEnum } from 'waldur-js-client';

import {
  BaseButton,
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
  describeSelector,
  DraftComponent,
  getComponentNameErrors,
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
  picked: boolean;
  error?: string;
  onPick(picked: boolean): void;
  onChange(component: DraftComponent): void;
  onSplit(): void;
  onRemove(): void;
}> = ({ component, picked, error, onPick, onChange, onSplit, onRemove }) => {
  const saved = Boolean(component.uuid);
  const nameId = `component-name-${component.key}`;
  return (
    <li
      className="border border-secondary rounded-lg p-4 flex flex-col gap-3"
      data-testid="draft-component"
    >
      <div className="flex items-start justify-between gap-3">
        <Checkbox
          checked={picked}
          disabled={saved}
          onCheckedChange={onPick}
          aria-label={translate('Pick {name} to merge', {
            name: component.name,
          })}
          label={describeSelector(component)}
          description={formatResourceCount(component.resources.length)}
        />
        <div className="flex gap-1">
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
  );
};

export const ComponentsStep: FC<{
  draft: WizardDraft;
  onChange(draft: WizardDraft): void;
  loading: boolean;
  erred: boolean;
  reload(): void;
}> = ({ draft, onChange, loading, erred, reload }) => {
  const [picked, setPicked] = useState<string[]>([]);
  if (loading) return <LoadingSpinner />;
  if (erred)
    return (
      <LoadingErred
        loadData={reload}
        message={translate('Unable to suggest components.')}
      />
    );
  const errors = getComponentNameErrors(draft.components);
  const setComponents = (components: DraftComponent[]) =>
    onChange({ ...draft, components });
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
      {draft.components.length ? (
        <ul className="mb-0 flex flex-col gap-3">
          {draft.components.map((component) => (
            <ComponentCard
              key={component.key}
              component={component}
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
                setComponents(
                  draft.components.filter((item) => item.key !== component.key),
                )
              }
            />
          ))}
        </ul>
      ) : (
        <NoResult
          title={translate('No components')}
          message={translate(
            'Nothing is selected, so there is nothing to group. Go back to pick resources, or create the infosystem and add components later.',
          )}
          noAction
        />
      )}
    </div>
  );
};
