import { PlusIcon } from '@phosphor-icons/react';
import { isEqual } from 'es-toolkit';
import { FC, useMemo, useRef } from 'react';
import { Field } from 'react-final-form';
import { FieldArray, FieldArrayRenderProps } from 'react-final-form-arrays';

import { BaseButton, Card, FormText } from 'waldur-ui';

import { translate } from '@/i18n';
import { RemovalActionButton } from '@/table/RemovalActionButton';
import { SimpleTable } from '@/table/SimpleTable';
import { renderFieldOrDash } from '@/table/utils';

import { QuestionAnswerField } from './QuestionAnswerField';

/** A question of a repeating group: one column of its rows. */
interface RepeatingGroupChild {
  uuid: string;
  description: string;
  question_type: string;
  required?: boolean;
  question_options?: { uuid: string; label: string }[];
  [key: string]: any;
}

export interface RepeatingGroupQuestion {
  uuid: string;
  required?: boolean;
  min_items?: number | null;
  max_items?: number | null;
  children?: RepeatingGroupChild[];
}

type Row = Record<string, unknown>;

interface GroupRow {
  key: string;
  name: string;
  remove: () => void;
}

const isBlank = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/** The row count the group allows, as an error message, or undefined. */
export const validateGroupRows = (
  question: RepeatingGroupQuestion,
  rows: Row[] | undefined,
): string | undefined => {
  const count = rows?.length ?? 0;
  const min = Math.max(question.min_items ?? 0, question.required ? 1 : 0);
  if (count < min) {
    return min === 1
      ? translate('Add at least one row.')
      : translate('Add at least {count} rows.', { count: min });
  }
  if (question.max_items != null && count > question.max_items) {
    return translate('Add at most {count} rows.', {
      count: question.max_items,
    });
  }
  return undefined;
};

/** Rows as the API keeps them: blank cells and empty rows left out. */
const storedRows = (rows: unknown) =>
  Array.isArray(rows)
    ? rows
        .map((row) =>
          Object.fromEntries(
            Object.entries(row || {}).filter(([, value]) => !isBlank(value)),
          ),
        )
        .filter((row) => Object.keys(row).length)
    : [];

// What the applicant entered and what the API returns differ only in blanks
// (a cleared cell is null in the form, missing once saved); neither makes
// the answer unsaved.
const sameRows = (a: unknown, b: unknown) =>
  isEqual(storedRows(a), storedRows(b));
const sameCell = (a: unknown, b: unknown) =>
  (isBlank(a) && isBlank(b)) || isEqual(a, b);

/**
 * Whether the rows answer the group in full, as submitting needs: at least
 * its minimum of rows, and one, and every required question answered in
 * each. A draft may hold less.
 */
export const isGroupAnswerComplete = (
  question: RepeatingGroupQuestion,
  rows: unknown,
): boolean => {
  if (!Array.isArray(rows) || !rows.length) return false;
  if (rows.length < (question.min_items ?? 0)) return false;
  const required = (question.children || []).filter((child) => child.required);
  return rows.every(
    (row) =>
      row &&
      typeof row === 'object' &&
      required.every((child) => !isBlank((row as Row)[child.uuid])),
  );
};

/** Why a cell is invalid, once the applicant has been there. */
const CellError: FC<{ name: string }> = ({ name }) => (
  <Field
    name={name}
    subscription={{ error: true, touched: true, submitFailed: true }}
    render={({ meta }) =>
      (meta.touched || meta.submitFailed) && typeof meta.error === 'string' ? (
        <FormText variant="danger" className="mt-1">
          {meta.error}
        </FormText>
      ) : null
    }
  />
);

const getColumns = (children: RepeatingGroupChild[], disabled: boolean) => [
  ...children.map((child) => ({
    title: child.required ? `${child.description} *` : child.description,
    // A cell's value is kept under its question's UUID, as the API keeps it.
    render: ({ row }: { row: GroupRow }) => (
      <>
        <QuestionAnswerField
          question={child as any}
          name={`${row.name}.${child.uuid}`}
          disabled={disabled}
          isEqual={sameCell}
        />
        <CellError name={`${row.name}.${child.uuid}`} />
      </>
    ),
  })),
  ...(disabled
    ? []
    : [
        {
          title: '',
          headerClassName: 'w-[5px]',
          render: ({ row }: { row: GroupRow }) => (
            <RemovalActionButton
              size="md"
              action={row.remove}
              aria-label={translate('Remove row')}
            />
          ),
        },
      ]),
];

const GroupRows: FC<
  FieldArrayRenderProps<Row, HTMLElement> & {
    question: RepeatingGroupQuestion;
    disabled: boolean;
  }
> = ({ fields, meta, question, disabled }) => {
  const children = useMemo(() => question.children || [], [question.children]);
  const columns = useMemo(
    () => getColumns(children, disabled),
    [children, disabled],
  );
  // Rows are named by position, which shifts when one is removed; a key of
  // its own keeps each row's inputs with it, not with the position.
  const count = fields.length ?? 0;
  const keys = useRef<string[]>([]);
  const nextKey = useRef(0);
  while (keys.current.length < count) {
    keys.current.push(String(nextKey.current++));
  }
  keys.current.length = count;
  const atMax = question.max_items != null && count >= question.max_items;
  return (
    <>
      {count > 0 && (
        <Card variant="table" bordered className="mb-2">
          <SimpleTable<GroupRow>
            rows={fields.map((name, index) => ({
              key: keys.current[index],
              name,
              remove: () => {
                keys.current.splice(index, 1);
                fields.remove(index);
              },
            }))}
            rowKey="key"
            columns={columns}
          />
        </Card>
      )}
      {!disabled && (
        <div>
          <BaseButton
            label={translate('Add row')}
            iconNode={<PlusIcon weight="bold" />}
            onClick={() => fields.push({})}
            variant="tertiary"
            size="sm"
            disabled={atMax}
            disabledReason={
              atMax
                ? translate('This answer takes at most {count} rows.', {
                    count: question.max_items,
                  })
                : undefined
            }
          />
        </div>
      )}
      {/* Removing the last row leaves the array dirty, not touched. */}
      {(meta.touched || meta.dirty || meta.submitFailed) &&
        typeof meta.error === 'string' && (
          <FormText variant="danger" role="alert">
            {meta.error}
          </FormText>
        )}
    </>
  );
};

/**
 * A repeating group answered as rows: one column per question of the group,
 * as many rows as the applicant adds within the group's bounds. The value is
 * the API's: a list of rows, each mapping a question's UUID to its answer.
 * The form must have `final-form-arrays`' mutators.
 */
export const RepeatingGroupField: FC<{
  question: RepeatingGroupQuestion;
  name: string;
  disabled?: boolean;
}> = ({ question, name, disabled = false }) => (
  <FieldArray<Row>
    name={name}
    validate={(rows) => validateGroupRows(question, rows)}
    isEqual={sameRows}
  >
    {(props) => (
      <GroupRows {...props} question={question} disabled={disabled} />
    )}
  </FieldArray>
);

/** A cell's answer as text: an option's label for a select. */
const cellText = (child: RepeatingGroupChild, value: unknown): string => {
  if (isBlank(value)) return '';
  const values = Array.isArray(value) ? value : [value];
  if (['single_select', 'multi_select'].includes(child.question_type)) {
    return values
      .map(
        (uuid) =>
          child.question_options?.find((option) => option.uuid === uuid)
            ?.label ?? String(uuid),
      )
      .join(', ');
  }
  if (typeof value === 'boolean') {
    return value ? translate('Yes') : translate('No');
  }
  return values.map(String).join(', ');
};

/** A repeating group's saved rows, read-only: a column per question. */
export const RepeatingGroupAnswer: FC<{
  question: RepeatingGroupQuestion;
  rows: unknown;
}> = ({ question, rows }) => {
  const children = question.children || [];
  if (!Array.isArray(rows) || !rows.length) {
    return <>{translate('N/A')}</>;
  }
  return (
    <Card variant="table" bordered>
      <SimpleTable<{ key: number; row: Row }>
        rows={rows.map((row, index) => ({ key: index, row }))}
        rowKey="key"
        columns={children.map((child) => ({
          title: child.description,
          render: ({ row }) =>
            renderFieldOrDash(cellText(child, row.row?.[child.uuid])),
        }))}
      />
    </Card>
  );
};
