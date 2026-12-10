import { PlusIcon } from '@phosphor-icons/react';
import { isEqual } from 'es-toolkit';
import { FC, useMemo, useRef } from 'react';
import { Field } from 'react-final-form';
import { FieldArray, FieldArrayRenderProps } from 'react-final-form-arrays';

import {
  formatE164PhoneNumber,
  isLegacyPhoneNumber,
  legacyPhoneNumberHint,
  submittablePhoneNumber,
} from 'waldur-form';
import { BaseButton, Card, cn, FieldScope, FormText } from 'waldur-ui';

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

/** Why a cell is invalid, once the applicant has been there. A phone
 * number held to E.164 form for submitting says, when it was saved before
 * numbers were checked, what submitting needs (at once, as a hint), and when
 * it was changed to an invalid number, that a draft leaves it out. */
const CellError: FC<{ name: string; strictPhoneNumber?: boolean }> = ({
  name,
  strictPhoneNumber,
}) => (
  <Field
    name={name}
    subscription={{
      error: true,
      touched: true,
      submitFailed: true,
      ...(strictPhoneNumber ? { value: true, initial: true } : {}),
    }}
    render={({ input, meta }) => {
      if (strictPhoneNumber && isLegacyPhoneNumber(input.value, meta.initial)) {
        return (
          <FormText variant="warning" className="mt-1" role="status">
            {legacyPhoneNumberHint()}
          </FormText>
        );
      }
      return (meta.touched || meta.submitFailed) &&
        typeof meta.error === 'string' ? (
        <FormText variant="danger" className="mt-1">
          {meta.error}
          {strictPhoneNumber && !isBlank(input.value) && (
            <span className="block text-tertiary">
              {translate("Not saved until it's a valid number.")}
            </span>
          )}
        </FormText>
      ) : null;
    }}
  />
);

/**
 * The narrowest a cell's control may get. The table scrolls sideways instead
 * of squeezing a cell past it: a number or a select squeezed to "040-1" or
 * "Countr" can't be read. A phone number stacks its country code above the
 * number at this width and sits beside it once the cell has room.
 */
const CELL_MIN_WIDTH: Record<string, string> = {
  phone_number: 'min-w-50',
  single_select: 'min-w-40',
  multi_select: 'min-w-40',
  date: 'min-w-40',
  boolean: '',
};
const cellMinWidth = (questionType: string) =>
  CELL_MIN_WIDTH[questionType] ?? 'min-w-36';

const getColumns = (
  children: RepeatingGroupChild[],
  disabled: boolean,
  strictPhoneNumbers: boolean,
) => [
  ...children.map((child) => {
    const strictPhoneNumber =
      strictPhoneNumbers && child.question_type === 'phone_number';
    return {
      title: child.required ? `${child.description} *` : child.description,
      // A cell's value is kept under its question's UUID, as the API keeps
      // it. Each cell is a field of its own, named after its column: in a
      // scope of its own, the group's label does not name its first cell.
      render: ({ row }: { row: GroupRow }) => (
        <div className={cellMinWidth(child.question_type)}>
          <FieldScope>
            <QuestionAnswerField
              question={child as any}
              name={`${row.name}.${child.uuid}`}
              disabled={disabled}
              isEqual={sameCell}
              aria-label={child.description}
              validate={strictPhoneNumber ? submittablePhoneNumber : undefined}
            />
            <CellError
              name={`${row.name}.${child.uuid}`}
              strictPhoneNumber={strictPhoneNumber}
            />
          </FieldScope>
        </div>
      ),
    };
  }),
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

/**
 * A shadow at an edge of the table's scroll container while there is more to
 * scroll to that way: a cover in the card's own surface color scrolls with the content
 * and hides the shadow once the edge is reached. Without it a phone's overlay
 * scrollbar gives no sign that the columns go on. A dark shadow is lost on
 * the dark theme's surface, so there the edge is a light tint instead.
 */
const SCROLL_EDGES =
  '[--scroll-edge:color-mix(in_srgb,var(--shadow-color)_18%,transparent)] dark:[--scroll-edge:color-mix(in_srgb,var(--text-primary)_22%,transparent)] [&_div:has(>table)]:[background:linear-gradient(to_right,var(--card-surface-bg,var(--bg-primary))_30%,transparent)_left/32px_100%_no-repeat_local,linear-gradient(to_left,var(--card-surface-bg,var(--bg-primary))_30%,transparent)_right/32px_100%_no-repeat_local,radial-gradient(farthest-side_at_0_50%,var(--scroll-edge),transparent)_left/12px_100%_no-repeat_scroll,radial-gradient(farthest-side_at_100%_50%,var(--scroll-edge),transparent)_right/12px_100%_no-repeat_scroll]';

const GroupRows: FC<
  FieldArrayRenderProps<Row, HTMLElement> & {
    question: RepeatingGroupQuestion;
    disabled: boolean;
    strictPhoneNumbers: boolean;
  }
> = ({ fields, meta, question, disabled, strictPhoneNumbers }) => {
  const children = useMemo(() => question.children || [], [question.children]);
  const columns = useMemo(
    () => getColumns(children, disabled, strictPhoneNumbers),
    [children, disabled, strictPhoneNumbers],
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
        <Card variant="table" bordered className={cn('mb-2', SCROLL_EDGES)}>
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
  /** Phone number cells are held to E.164 form for submitting, as the
   * proposal form's own phone questions are (see ChecklistQuestionInput). */
  strictPhoneNumbers?: boolean;
}> = ({ question, name, disabled = false, strictPhoneNumbers = false }) => (
  <FieldArray<Row>
    name={name}
    validate={(rows) => validateGroupRows(question, rows)}
    isEqual={sameRows}
  >
    {(props) => (
      <GroupRows
        {...props}
        question={question}
        disabled={disabled}
        strictPhoneNumbers={strictPhoneNumbers}
      />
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
  if (child.question_type === 'phone_number' && typeof value === 'string') {
    return formatE164PhoneNumber(value);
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
