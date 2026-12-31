import { FC, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  WorkflowChanges,
  WorkflowDescription,
  WorkflowEntityChange,
  WorkflowFieldChange,
} from 'waldur-js-client';
import {
  Column,
  ExpandableContainer,
  renderFieldOrDash,
  Table,
  useRowsTable,
} from 'waldur-table';
import { Badge, PropertyItem } from 'waldur-ui';

import { stepFieldLabel } from '../workflow-description/explain';
import { StepSummary } from '../workflow-description/StepSummary';
import { fromDescription } from '../workflow-description/summary';

type Section = 'steps' | 'call' | 'proposal_roles' | 'panels' | 'forms';

interface DiffRow {
  id: string;
  section: Section;
  name: string;
  oldName?: string | null;
  change: WorkflowEntityChange['change'];
  kind: WorkflowFieldChange['kind'];
  stepKey?: string;
  fields: WorkflowFieldChange[];
}

const sectionLabel = (section: Section): string =>
  ({
    steps: translate('Step'),
    call: translate('Call setting'),
    proposal_roles: translate('Evaluator role'),
    panels: translate('Panel'),
    forms: translate('Form'),
  })[section];

const changeLabel = (change: DiffRow['change']): string =>
  ({
    added: translate('Added'),
    removed: translate('Removed'),
    changed: translate('Changed'),
    moved: translate('Moved'),
  })[change];

const changeVariant = (change: DiffRow['change']) =>
  (
    ({
      added: 'success',
      removed: 'danger',
      changed: 'blue',
      moved: 'neutral',
    }) as const
  )[change];

const fieldLabel = (field: string): string => stepFieldLabel(field);

/** Whether a call's change is a step's own wording of its mail, which belongs
 * to the step: `notification_overrides.<mail>/<variant>/<step>`. The call's
 * own wording names no step. */
export const isStepWording = ({ field }: Pick<WorkflowFieldChange, 'field'>) =>
  /^notification_overrides\.[^/]*\/[^/]*\/[^/]+$/.test(field);

const formatValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') {
    return translate('not set');
  }
  if (typeof value === 'boolean') {
    return value ? translate('yes') : translate('no');
  }
  if (Array.isArray(value)) {
    return value.length ? value.map(formatValue).join(', ') : translate('none');
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.length
      ? entries
          .map(
            ([key, item]) => `${key.replace(/_/g, ' ')}: ${formatValue(item)}`,
          )
          .join('; ')
      : translate('none');
  }
  return String(value);
};

/** What changed in a field: "14 → 21", or what was added and removed. */
export const fieldChangeText = (change: WorkflowFieldChange): string => {
  const parts: string[] = [];
  if (change.added.length) {
    parts.push(
      translate('added {values}', {
        values: change.added.map(formatValue).join(', '),
      }),
    );
  }
  if (change.removed.length) {
    parts.push(
      translate('removed {values}', {
        values: change.removed.map(formatValue).join(', '),
      }),
    );
  }
  return parts.length
    ? parts.join('; ')
    : `${formatValue(change.old)} → ${formatValue(change.new)}`;
};

/** The rows of a diff: behaviour changes first, cosmetic ones after. */
export const diffRows = (changes: WorkflowChanges): DiffRow[] => {
  const rows: DiffRow[] = [];
  const entities = (section: Section, list: WorkflowEntityChange[]) =>
    list.forEach((entity) =>
      rows.push({
        id: `${section}:${entity.key}`,
        section,
        name: entity.name,
        oldName: entity.old_name,
        change: entity.change,
        kind: entity.kind,
        stepKey: section === 'steps' ? entity.key : undefined,
        fields: entity.fields,
      }),
    );
  entities('steps', changes.steps);
  changes.call.forEach((field) =>
    rows.push({
      id: `call:${field.field}`,
      section: isStepWording(field) ? 'steps' : 'call',
      name: fieldLabel(field.field),
      change: 'changed',
      kind: field.kind,
      fields: [field],
    }),
  );
  entities('proposal_roles', changes.proposal_roles);
  entities('panels', changes.panels);
  entities('forms', changes.forms);
  return [
    ...rows.filter((row) => row.kind === 'behaviour'),
    ...rows.filter((row) => row.kind === 'cosmetic'),
  ];
};

/** How many behavioral and cosmetic changes there are, in a sentence. */
export const diffSummary = (changes: WorkflowChanges): string => {
  const behaviour = changes.summary.behaviour ?? 0;
  const cosmetic = changes.summary.cosmetic ?? 0;
  if (!behaviour) return translate('No behavioral changes.');
  return behaviour === 1
    ? translate('1 behavioral change, {cosmetic} cosmetic.', { cosmetic })
    : translate('{count} behavioral changes, {cosmetic} cosmetic.', {
        count: behaviour,
        cosmetic,
      });
};

/**
 * The changes between two versions of a call's workflow, by step and
 * field, each marked as behavior or cosmetic (names, descriptions). With the
 * descriptions of both sides, a changed step shows its summary before and
 * after in the expanded row.
 */
export const WorkflowDiffView: FC<{
  changes: WorkflowChanges;
  before?: WorkflowDescription;
  after?: WorkflowDescription;
  /** The table's own name, where a page shows more than one. */
  table?: string;
}> = ({ changes, before, after, table = 'WorkflowDiff' }) => {
  const rows = useMemo(() => diffRows(changes), [changes]);
  const tableProps = useRowsTable(table, rows, rows);
  const Details = useMemo(() => {
    const sentence = (
      description: WorkflowDescription | undefined,
      row: DiffRow,
    ) => {
      const step =
        row.kind === 'behaviour' &&
        description?.steps.find((s) => s.key === row.stepKey);
      return step ? (
        <StepSummary
          step={fromDescription(step, description)}
          className="text-sm mb-0"
        />
      ) : null;
    };
    return function DiffDetails({ row }: { row: DiffRow }) {
      return (
        // Sentences wrap on a phone instead of scrolling sideways.
        <ExpandableContainer
          asTable
          className="max-sm:max-w-[calc(100cqw-30px)]"
        >
          {row.fields.map((field, index) => (
            <PropertyItem
              key={index}
              label={fieldLabel(field.field)}
              value={fieldChangeText(field)}
            />
          ))}
          <PropertyItem
            label={translate('Before')}
            value={sentence(before, row)}
          />
          <PropertyItem
            label={translate('After')}
            value={sentence(after, row)}
          />
        </ExpandableContainer>
      );
    };
  }, [before, after]);
  const columns: Column<DiffRow>[] = [
    // Type, What and Change hold a label, a name and a badge: sized to them,
    // so Details gets the rest of the width.
    {
      title: translate('Type'),
      width: '12%',
      render: ({ row }) => sectionLabel(row.section),
    },
    {
      title: translate('What'),
      width: '22%',
      render: ({ row }) => (
        <span>
          <span className="text-primary">{row.name}</span>
          {row.oldName && (
            <span className="text-quaternary">
              {' '}
              {translate('(was {name})', { name: row.oldName })}
            </span>
          )}
        </span>
      ),
    },
    {
      title: translate('Change'),
      width: '18%',
      render: ({ row }) => (
        <div className="flex gap-1">
          <Badge
            variant={changeVariant(row.change)}
            size="sm"
            shape="pill"
            tone="outline"
          >
            {changeLabel(row.change)}
          </Badge>
          <Badge
            variant={row.kind === 'cosmetic' ? 'neutral' : 'warning'}
            size="sm"
            shape="pill"
            tone="outline"
          >
            {row.kind === 'cosmetic'
              ? translate('Cosmetic')
              : translate('Behavior')}
          </Badge>
        </div>
      ),
    },
    {
      title: translate('Details'),
      render: ({ row }) =>
        renderFieldOrDash(
          row.fields
            .map(
              (field) =>
                `${fieldLabel(field.field)}: ${fieldChangeText(field)}`,
            )
            .join('; '),
        ),
    },
  ];
  return (
    <div data-testid="workflow-diff">
      <Table<DiffRow>
        {...tableProps}
        showPageSizeSelector
        columns={columns}
        expandableRow={Details}
        isRowExpandable={(row) =>
          row.fields.length > 0 ||
          Boolean(row.stepKey && row.kind === 'behaviour' && (before || after))
        }
        verboseName={translate('Changes')}
        hideTitle
        hasActionBar={false}
        minHeight="auto"
        cardBordered={false}
        bodyClassName="p-0"
        placeholderHasRetry={false}
      />
    </div>
  );
};
