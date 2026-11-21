import { FC, useMemo } from 'react';
import { DiscoveredResource, HeldResource } from 'waldur-js-client';

import {
  Checkbox,
  FormField,
  FormLabel,
  Input,
  NativeSelect,
  NoResult,
} from 'waldur-ui';

import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { ResourceLink } from '@/resource/ResourceLink';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import { formatExpectedRange, getRoleOptions } from '../utils';

import { describeSuggestionSelector, SuggestionRow } from './discovery';

const ResourceList: FC<{ resources: DiscoveredResource[] }> = ({
  resources,
}) => (
  <ul className="mb-0 ps-4 list-disc text-sm">
    {resources.map((resource) => (
      <li key={resource.uuid}>
        <ResourceLink uuid={resource.uuid} label={resource.name} />
        <span className="text-tertiary">
          {' · '}
          {[resource.state, resource.plan_name, resource.project_name]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </li>
    ))}
  </ul>
);

const SuggestionCard: FC<{
  row: SuggestionRow;
  onChange(row: SuggestionRow): void;
}> = ({ row, onChange }) => {
  const { suggestion } = row;
  const expected = formatExpectedRange(
    suggestion.expected_min,
    suggestion.expected_max,
  );
  return (
    <div
      className="border border-secondary rounded-lg p-4 flex flex-col gap-3"
      data-testid="discovery-suggestion"
    >
      <Checkbox
        checked={row.selected}
        onCheckedChange={(selected) => onChange({ ...row, selected })}
        label={translate('Add as a component')}
        description={describeSuggestionSelector(suggestion)}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
        <FormField>
          <FormLabel>{translate('Component name')}</FormLabel>
          <Input
            value={row.name}
            disabled={!row.selected}
            onChange={(event) => onChange({ ...row, name: event.target.value })}
          />
        </FormField>
        <FormField>
          <FormLabel>{translate('Role')}</FormLabel>
          <NativeSelect
            value={row.role}
            disabled={!row.selected}
            onChange={(event) =>
              onChange({
                ...row,
                role: event.target.value as SuggestionRow['role'],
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
      <div className="text-sm">
        {expected
          ? translate('Expected count: {range}', { range: expected })
          : null}
      </div>
      <ResourceList resources={suggestion.resources} />
    </div>
  );
};

const HeldList: FC<{ held: HeldResource[] }> = ({ held }) => {
  const columns = useMemo<Column<HeldResource>[]>(
    () => [
      {
        title: translate('Resource'),
        render: ({ row }) => <ResourceLink uuid={row.uuid} label={row.name} />,
      },
      { title: translate('State'), render: ({ row }) => row.state },
      {
        title: translate('Project'),
        render: ({ row }) => renderFieldOrDash(row.project_name),
      },
      {
        title: translate('Infosystem'),
        // Null when the holder is an infosystem the caller cannot see.
        render: ({ row }) =>
          row.infosystem_uuid ? (
            <Link
              state="infosystem.components"
              params={{ infosystem_uuid: row.infosystem_uuid }}
              label={row.infosystem_name}
            />
          ) : (
            translate('Another infosystem')
          ),
      },
      {
        title: translate('Component'),
        render: ({ row }) => renderFieldOrDash(row.component_name),
      },
    ],
    [],
  );
  return <SimpleTable<HeldResource> columns={columns} rows={held} />;
};

/**
 * What discovery found: groups of resources no infosystem holds yet, each a
 * component to add, and the resources other infosystems already hold.
 */
export const SuggestionsPicker: FC<{
  rows: SuggestionRow[];
  held: HeldResource[];
  onChange(rows: SuggestionRow[]): void;
}> = ({ rows, held, onChange }) => (
  <div className="flex flex-col gap-4">
    {rows.length ? (
      rows.map((row) => (
        <SuggestionCard
          key={row.key}
          row={row}
          onChange={(changed) =>
            onChange(
              rows.map((item) => (item.key === changed.key ? changed : item)),
            )
          }
        />
      ))
    ) : (
      <NoResult
        title={translate('Nothing to suggest')}
        message={translate(
          'Every resource here is already part of an infosystem, or there are none yet. Components can be added later.',
        )}
        noAction
      />
    )}
    {held.length > 0 && (
      <section>
        <h5 className="mb-2">{translate('Already in other infosystems')}</h5>
        <HeldList held={held} />
      </section>
    )}
  </div>
);
