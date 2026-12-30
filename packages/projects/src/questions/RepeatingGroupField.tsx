import { PlusIcon } from '@phosphor-icons/react';
import { isEqual } from 'es-toolkit';
import { getIn } from 'final-form';
import { FC, useEffect, useId, useMemo, useRef } from 'react';
import { Field, useForm } from 'react-final-form';
import { FieldArray, FieldArrayRenderProps } from 'react-final-form-arrays';
import {
  isLegacyPhoneNumber,
  legacyPhoneNumberHint,
  submittablePhoneNumber,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { RemovalActionButton, SimpleTable } from 'waldur-table';
import {
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardToolbar,
  cn,
  FieldScope,
  FormLabel,
  FormText,
  useElementWidth,
} from 'waldur-ui';

import {
  breaksColumnRules,
  ColumnTotalState,
  DuplicateCell,
  duplicateMessage,
  findDuplicateCells,
  getColumnTotals,
  GroupColumnRules,
  meetsColumnRules,
  toHexUuid,
  totalAboveMaxMessage,
} from './groupColumnRules';
import { QuestionAnswerField } from './QuestionAnswerField';
import {
  DependencyCheck,
  DependencyCondition,
  DependencyInfo,
  evaluateCondition,
  requiredWhenCondition,
} from './questionDependencies';
import { isAnswerCountMet } from './questionTypes';

/** A question of a repeating group: one column of its rows. */
export interface RepeatingGroupChild {
  uuid: string;
  description: string;
  question_type: string;
  required?: boolean;
  question_options?: { uuid: string; label: string }[];
  /** The answers that show it: those to top-level questions, in every row,
   * and those to other questions of the group, in their own row. */
  dependencies_info?: DependencyInfo | null;
  [key: string]: any;
}

/** A group with its questions and its rules across rows (see
 * groupColumnRules). */
export interface RepeatingGroupQuestion extends GroupColumnRules {
  uuid: string;
  required?: boolean;
  min_items?: number | null;
  max_items?: number | null;
  children?: RepeatingGroupChild[];
}

export type Row = Record<string, unknown>;

const ALWAYS_SHOWN: DependencyCheck = () => true;

/**
 * Which questions of the group are shown: in `row`, by its own answers to
 * the questions of the group that a condition names, and by the form's
 * top-level answers to the others (`meetsDependencies`). Without a row, a
 * condition on a question of the group counts as met while that question
 * may be shown: the questions shown in some row, if not in all.
 */
const getShownIn = (
  question: RepeatingGroupQuestion,
  meetsDependencies: DependencyCheck,
  row?: unknown,
): RepeatingGroupChild[] => {
  const children = question.children || [];
  const byHex = new Map(
    children.map((child) => [toHexUuid(child.uuid) ?? child.uuid, child]),
  );
  const cells = row && typeof row === 'object' ? (row as Row) : undefined;
  const siblingOf = (condition: DependencyCondition) =>
    condition.question_uuid
      ? byHex.get(toHexUuid(condition.question_uuid) ?? condition.question_uuid)
      : undefined;
  const shown = new Map<RepeatingGroupChild, boolean>();
  const isShown = (child: RepeatingGroupChild): boolean => {
    if (!shown.has(child)) {
      shown.set(child, false); // a dependency cycle hides its questions
      const info = child.dependencies_info;
      let result = true;
      if (info?.conditions?.length) {
        const results = info.conditions.map((condition) => {
          const sibling = siblingOf(condition);
          if (!sibling) {
            return meetsDependencies({ logic: 'and', conditions: [condition] });
          }
          if (!isShown(sibling)) return false;
          return row === undefined
            ? true
            : evaluateCondition(condition, cells?.[sibling.uuid]);
        });
        result =
          info.logic === 'or' ? results.some(Boolean) : results.every(Boolean);
      }
      shown.set(child, result);
    }
    return shown.get(child);
  };
  return children.filter(isShown);
};

/**
 * The questions of a group the form's top-level answers show, in some row if
 * not in all: one shown only for an answer of its own row is among them. One
 * the top-level answers hide is left out of every row, as a hidden top-level
 * question is left out of the form: not asked, not required, and its answers
 * in the rows kept.
 */
export const getShownChildren = (
  question: RepeatingGroupQuestion,
  meetsDependencies: DependencyCheck = ALWAYS_SHOWN,
): RepeatingGroupChild[] => getShownIn(question, meetsDependencies);

/**
 * The questions of a group shown in `row`: those the top-level answers show
 * whose conditions on other questions of the group the row's answers meet,
 * as the backend decides it row by row. A question hidden in a row is not
 * asked there and not required.
 */
export const getRowShownChildren = (
  question: RepeatingGroupQuestion,
  row: unknown,
  meetsDependencies: DependencyCheck = ALWAYS_SHOWN,
): RepeatingGroupChild[] => getShownIn(question, meetsDependencies, row ?? {});

/**
 * The questions of a group that `row` must answer: of those it shows, the
 * ones required always, and the ones whose condition the shown answer it
 * names meets: the row's own for a question of the group, the form's for a
 * top-level one (`meetsDependencies`; without it such a condition is never
 * met).
 */
export const getRowRequiredChildren = (
  question: RepeatingGroupQuestion,
  row: unknown,
  meetsDependencies?: DependencyCheck,
): RepeatingGroupChild[] => {
  const shown = getRowShownChildren(question, row, meetsDependencies);
  const cells = row && typeof row === 'object' ? (row as Row) : {};
  return shown.filter((child) => {
    if (child.required) return true;
    const condition = requiredWhenCondition(child);
    if (!condition) return false;
    const sibling = (question.children || []).find(
      (other) =>
        (toHexUuid(other.uuid) ?? other.uuid) ===
        (toHexUuid(condition.question_uuid) ?? condition.question_uuid),
    );
    if (!sibling) {
      return Boolean(
        meetsDependencies?.({ logic: 'and', conditions: [condition] }),
      );
    }
    return (
      shown.includes(sibling) &&
      evaluateCondition(condition, cells[sibling.uuid])
    );
  });
};

/** Whether `key` names a question of the group. */
const isGroupQuestion = (question: RepeatingGroupQuestion, key: string) =>
  (question.children || []).some(
    (child) =>
      (toHexUuid(child.uuid) ?? child.uuid) === (toHexUuid(key) ?? key),
  );

/**
 * The rows with only the cells each shows, and the questions shown in at
 * least one of them: what the group's rules across rows are judged on, as
 * the backend judges them.
 */
const shownCells = (
  question: RepeatingGroupQuestion,
  rows: unknown[],
  meetsDependencies?: DependencyCheck,
) => {
  const columns = new Set<RepeatingGroupChild>();
  const shownRows = rows.map((row) => {
    if (!row || typeof row !== 'object') return row;
    const shown = getRowShownChildren(question, row, meetsDependencies);
    shown.forEach((child) => columns.add(child));
    const keep = new Set(
      shown.map((child) => toHexUuid(child.uuid) ?? child.uuid),
    );
    return Object.fromEntries(
      Object.entries(row as Row).filter(
        ([key]) =>
          !isGroupQuestion(question, key) || keep.has(toHexUuid(key) ?? key),
      ),
    );
  });
  return {
    rows: shownRows,
    columns: (question.children || []).filter((child) => columns.has(child)),
  };
};

interface GroupRow {
  key: string;
  name: string;
  remove: () => void;
  /** The cells whose answer an earlier row already gave, by question: the
   * number of that row. */
  duplicates: Record<string, number>;
  /** The questions the row shows, by UUID: its own answers may hide some
   * the form's top-level answers show. */
  shown: Set<string>;
  /** The questions the row must answer, by UUID: some only for an answer
   * of the row or of the form. */
  required: Set<string>;
  /** Whether the row must answer a question for the form's values as they
   * are when its cell is checked, which may be before `required` is redrawn. */
  requiredNow: (uuid: string, allValues: unknown) => boolean;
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
  // An optional group may be left out altogether: its minimum is asked of
  // whoever starts it.
  if (!count && !question.required) return undefined;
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
 * its minimum of rows, and one, and every required question a row shows
 * answered in it, a multi-select with at least its minimum of options, and
 * the group's rules across rows kept on the cells shown: every total within
 * its limit, and met where it must be met exactly, and no answer repeated in
 * a column that must differ. A draft may hold less.
 */
export const isGroupAnswerComplete = (
  question: RepeatingGroupQuestion,
  rows: unknown,
  meetsDependencies?: DependencyCheck,
): boolean => {
  if (!Array.isArray(rows) || !rows.length) return false;
  if (rows.length < (question.min_items ?? 0)) return false;
  const shown = shownCells(question, rows, meetsDependencies);
  if (!meetsColumnRules(question, shown.columns, shown.rows)) return false;
  return rows.every(
    (row) =>
      row &&
      typeof row === 'object' &&
      getRowRequiredChildren(question, row, meetsDependencies).every(
        (child) => {
          const value = (row as Row)[child.uuid];
          // Spaces alone are no answer, as the server trims them.
          const blankText = typeof value === 'string' && !value.trim();
          return (
            !isBlank(value) && !blankText && isAnswerCountMet(child, value)
          );
        },
      ),
  );
};

/** Whether the rows break a rule across rows that the backend refuses on
 * save, among the cells each row shows. */
export const breaksGroupRules = (
  question: RepeatingGroupQuestion,
  rows: unknown,
  meetsDependencies?: DependencyCheck,
): boolean => {
  if (!Array.isArray(rows)) return false;
  const shown = shownCells(question, rows, meetsDependencies);
  return breaksColumnRules(question, shown.columns, shown.rows);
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

/** The same floors in pixels, for telling whether a table fits. */
const CELL_MIN_PX: Record<string, number> = {
  phone_number: 200,
  single_select: 160,
  multi_select: 160,
  date: 160,
  boolean: 48,
};
// A cell's padding, and the column of the remove action.
const CELL_PADDING_PX = 32;
const REMOVE_COLUMN_PX = 56;

/** The narrowest the table of these questions can be without scrolling. */
const tableMinWidth = (children: RepeatingGroupChild[], disabled: boolean) =>
  children.reduce(
    (sum, child) =>
      sum + (CELL_MIN_PX[child.question_type] ?? 144) + CELL_PADDING_PX,
    disabled ? 0 : REMOVE_COLUMN_PX,
  );

/** A question of a row as a field, with why it is invalid below it. */
const RowCell: FC<{
  child: RepeatingGroupChild;
  rowName: string;
  disabled: boolean;
  strictPhoneNumbers: boolean;
  /** The earlier row this cell's answer repeats, in a column that must
   * differ from row to row. */
  duplicateOf?: number;
  /** Whether the row must answer it, always or for the answers given. */
  required: boolean;
  /** The same for the form's values as they are when the cell is checked. */
  requiredNow: GroupRow['requiredNow'];
}> = ({
  child,
  rowName,
  disabled,
  strictPhoneNumbers,
  duplicateOf,
  required,
  requiredNow,
}) => {
  const asked = useMemo(
    () =>
      required === Boolean(child.required) ? child : { ...child, required },
    [child, required],
  );
  // New when `required` changes, which has the cell checked again: an answer
  // outside the row may have changed it after the form checked the cell.
  const fieldData = useMemo(() => ({ required }), [required]);
  const strictPhoneNumber =
    strictPhoneNumbers && child.question_type === 'phone_number';
  const duplicate = duplicateOf !== undefined && !disabled;
  const duplicateId = `${rowName}.${child.uuid}-duplicate`;
  // A cell's value is kept under its question's UUID, as the API keeps it.
  return (
    <>
      <QuestionAnswerField
        question={asked as any}
        name={`${rowName}.${child.uuid}`}
        disabled={disabled}
        isRequired={(allValues) => requiredNow(child.uuid, allValues)}
        data={fieldData}
        isEqual={sameCell}
        aria-label={child.description}
        validate={strictPhoneNumber ? submittablePhoneNumber : undefined}
        {...(duplicate
          ? {
              // Inputs read the ARIA state, dates and phone numbers
              // `isInvalid`; either way the cell shows as invalid.
              'aria-invalid': true,
              'aria-describedby': duplicateId,
              isInvalid: true,
            }
          : {})}
      />
      <CellError
        name={`${rowName}.${child.uuid}`}
        strictPhoneNumber={strictPhoneNumber}
      />
      {duplicate && (
        <FormText variant="warning" className="mt-1" id={duplicateId}>
          {translate('Same answer as row {row}.', { row: duplicateOf })}
        </FormText>
      )}
    </>
  );
};

/**
 * Questions whose answer needs a line of its own: a text area, a rich text
 * editor, the chips of a multi-select, a scale, a file list. In a row's card
 * they span the grid; any of them rules out the table.
 */
const WIDE_QUESTION_TYPES = new Set([
  'text_area',
  'rich_text',
  'multi_select',
  'likert',
  'file',
  'multiple_files',
]);
const isWide = (child: RepeatingGroupChild) =>
  WIDE_QUESTION_TYPES.has(child.question_type);

/** The most columns a group's rows are laid out as a table with. */
const MAX_TABLE_COLUMNS = 3;

/**
 * Whether a group's rows suit a table: a few short inputs side by side. More
 * columns, or a wide answer, overflow a form's width, and a table cut off at
 * the card's edge hides the questions past it (applicants did not find the
 * fifth of five); such a group lays each row out as a card instead. A group
 * of one question keeps its table whatever the question: one column takes
 * the whole width and cannot run past it (a reviewer's reply, one text area
 * per row). Even a group that suits a table takes cards where the table
 * would not fit (a phone): see GroupRows.
 */
export const fitsTable = (children: RepeatingGroupChild[]) =>
  children.length === 1 ||
  (children.length <= MAX_TABLE_COLUMNS && !children.some(isWide));

const getColumns = (
  children: RepeatingGroupChild[],
  disabled: boolean,
  strictPhoneNumbers: boolean,
) => [
  ...children.map((child) => ({
    title: child.required ? `${child.description} *` : child.description,
    // Each cell is a field of its own, named after its column: in a scope
    // of its own, the group's label does not name its first cell.
    // A question the row's own answers hide is not asked in it.
    render: ({ row }: { row: GroupRow }) =>
      row.shown.has(child.uuid) ? (
        <div className={cellMinWidth(child.question_type)}>
          <FieldScope>
            <RowCell
              child={child}
              rowName={row.name}
              disabled={disabled}
              strictPhoneNumbers={strictPhoneNumbers}
              duplicateOf={row.duplicates[child.uuid]}
              required={row.required.has(child.uuid)}
              requiredNow={row.requiredNow}
            />
          </FieldScope>
        </div>
      ) : null,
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

/**
 * Questions whose control does not take its label from FieldScope: a switch,
 * the radios of a scale, a file upload. Their cell is a group the label names,
 * so a scale's radios are not left with only "Agree" to go by.
 */
const SELF_LABELLED_TYPES = new Set([
  'boolean',
  'confirmation',
  'likert',
  'file',
  'multiple_files',
]);

/** A question of a row's card, labelled above its field. */
const CardCell: FC<{
  child: RepeatingGroupChild;
  rowName: string;
  disabled: boolean;
  strictPhoneNumbers: boolean;
  duplicateOf?: number;
  required: boolean;
  requiredNow: GroupRow['requiredNow'];
}> = ({
  child,
  rowName,
  disabled,
  strictPhoneNumbers,
  duplicateOf,
  required,
  requiredNow,
}) => {
  const labelId = useId();
  const grouped = SELF_LABELLED_TYPES.has(child.question_type);
  return (
    <div
      className={cn('min-w-0', isWide(child) && '@xl:col-span-2')}
      {...(grouped ? { role: 'group', 'aria-labelledby': labelId } : {})}
    >
      <FieldScope>
        <FormLabel id={labelId} required={required}>
          {child.description}
        </FormLabel>
        <RowCell
          child={child}
          rowName={rowName}
          disabled={disabled}
          strictPhoneNumbers={strictPhoneNumbers}
          duplicateOf={duplicateOf}
          required={required}
          requiredNow={requiredNow}
        />
      </FieldScope>
    </div>
  );
};

/**
 * A row as a card: its number and remove action on top, its questions
 * labelled in a grid below, two to a line where the card is wide and one
 * where it is narrow (by the card's width, not the page's: a form beside a
 * sidebar is narrow on a wide screen). A wide answer takes a line of its own.
 * Its title is not a heading: the card is a group named by it, and a heading
 * would sit below the form's own at whatever level it took.
 */
const RowCard: FC<{
  row: GroupRow;
  index: number;
  questions: RepeatingGroupChild[];
  disabled: boolean;
  strictPhoneNumbers: boolean;
}> = ({ row, index, questions, disabled, strictPhoneNumbers }) => {
  const title = translate('Row {number}', { number: index + 1 });
  return (
    <Card bordered size="sm" role="group" aria-label={title}>
      <CardHeader>
        <CardTitle as="div">{title}</CardTitle>
        {!disabled && (
          <CardToolbar>
            <RemovalActionButton
              size="md"
              action={row.remove}
              aria-label={translate('Remove row')}
            />
          </CardToolbar>
        )}
      </CardHeader>
      <CardContent className="@container">
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 @xl:grid-cols-2">
          {questions
            .filter((child) => row.shown.has(child.uuid))
            .map((child) => (
              <CardCell
                key={child.uuid}
                child={child}
                rowName={row.name}
                disabled={disabled}
                strictPhoneNumbers={strictPhoneNumbers}
                duplicateOf={row.duplicates[child.uuid]}
                required={row.required.has(child.uuid)}
                requiredNow={row.requiredNow}
              />
            ))}
        </div>
      </CardContent>
    </Card>
  );
};

/**
 * A shadow at an edge of the table's scroll container while there is more to
 * scroll to that way: a cover in the card's own surface color scrolls with the content
 * and hides the shadow once the edge is reached. Without it a phone's overlay
 * scrollbar gives no sign that the columns go on. A dark shadow is lost on
 * the dark theme's surface, so there the edge is a light tint instead.
 */
const SCROLL_EDGES =
  '[--scroll-edge:color-mix(in_srgb,var(--shadow-color)_18%,transparent)] dark:[--scroll-edge:color-mix(in_srgb,var(--text-primary)_22%,transparent)] [&_div:has(>table)]:[background:linear-gradient(to_right,var(--card-surface-bg,var(--bg-primary))_30%,transparent)_left/32px_100%_no-repeat_local,linear-gradient(to_left,var(--card-surface-bg,var(--bg-primary))_30%,transparent)_right/32px_100%_no-repeat_local,radial-gradient(farthest-side_at_0_50%,var(--scroll-edge),transparent)_left/12px_100%_no-repeat_scroll,radial-gradient(farthest-side_at_100%_50%,var(--scroll-edge),transparent)_right/12px_100%_no-repeat_scroll]';

/**
 * Clears a cell once its row's own answers hide it: the answer no longer
 * applies, and is not saved. A cell hidden when the form opens keeps what
 * was stored, and one hidden by a change of the top-level answers keeps its
 * answer, as a hidden top-level question does, even where a rule joins them
 * to the row's answers with "or".
 */
const useDropCellsHiddenByTheirRow = (
  name: string,
  keys: string[],
  children: RepeatingGroupChild[],
  rowShown: Set<string>[],
  values: unknown[],
  disabled: boolean,
) => {
  const form = useForm();
  const previous = useRef(
    new Map<string, { hidden: Set<string>; answers: string }>(),
  );
  // Each row's answers, and which questions it hides of those the top-level
  // answers may show, as a string, so that the effect runs only when they
  // change.
  const stateKey = JSON.stringify(
    keys.map((key, index) => [
      key,
      children
        .filter((child) => !rowShown[index]?.has(child.uuid))
        .map((child) => child.uuid),
      JSON.stringify(values[index] ?? null),
    ]),
  );
  useEffect(() => {
    const now = new Map<string, { hidden: Set<string>; answers: string }>();
    (JSON.parse(stateKey) as [string, string[], string][]).forEach(
      ([key, hidden, answers], index) => {
        const cells = new Set(hidden);
        now.set(key, { hidden: cells, answers });
        const before = previous.current.get(key);
        // Only a change of the row's own answers hides a cell by its row:
        // one made outside the group leaves the row as it was.
        if (!before || disabled || before.answers === answers) return;
        cells.forEach((uuid) => {
          const field = `${name}[${index}].${uuid}`;
          if (
            !before.hidden.has(uuid) &&
            !isBlank(getIn(form.getState().values, field))
          ) {
            form.change(field, undefined);
          }
        });
      },
    );
    previous.current = now;
  }, [stateKey, name, form, disabled]);
};

const GroupRows: FC<
  FieldArrayRenderProps<Row, HTMLElement> & {
    question: RepeatingGroupQuestion;
    disabled: boolean;
    strictPhoneNumbers: boolean;
    meetsDependencies?: DependencyCheck;
  }
> = ({
  fields,
  meta,
  question,
  disabled,
  strictPhoneNumbers,
  meetsDependencies,
}) => {
  // The check is new with every change of the form's values, while the
  // questions it shows seldom change: the columns are rebuilt only when
  // they do. A hidden question's cells are not drawn, so their fields are
  // not registered and not validated; final-form keeps their values.
  const shownKey = getShownChildren(question, meetsDependencies)
    .map((child) => child.uuid)
    .join(' ');
  const children = useMemo(() => {
    const shown = new Set(shownKey.split(' '));
    return (question.children || []).filter((child) => shown.has(child.uuid));
  }, [question.children, shownKey]);
  const values = Array.isArray(fields.value) ? fields.value : [];
  // The questions each row shows, and the cells the rules across rows are
  // judged on: a row's own answers may hide a question in it.
  const rowShown = values.map(
    (row) =>
      new Set(
        getRowShownChildren(question, row, meetsDependencies).map(
          (child) => child.uuid,
        ),
      ),
  );
  const rowRequired = values.map(
    (row) =>
      new Set(
        getRowRequiredChildren(question, row, meetsDependencies).map(
          (child) => child.uuid,
        ),
      ),
  );
  const judged = shownCells(question, values, meetsDependencies);
  // A column no row shows is left out of the table. Whether the rows are a
  // table goes by every question that may be shown, so that it does not
  // change as rows are answered.
  const usedKey = children
    .filter((child) => rowShown.some((shown) => shown.has(child.uuid)))
    .map((child) => child.uuid)
    .join(' ');
  const tableColumns = useMemo(() => {
    const used = new Set(usedKey.split(' '));
    return children.filter((child) => used.has(child.uuid));
  }, [children, usedKey]);
  // The width the rows have. Unmeasured (0: not laid out yet, or no layout
  // at all, as in tests) counts as room enough.
  const [widthRef, width] = useElementWidth();
  const asTable =
    fitsTable(children) &&
    (width === 0 || width >= tableMinWidth(children, disabled));
  const columns = useMemo(
    () => getColumns(tableColumns, disabled, strictPhoneNumbers),
    [tableColumns, disabled, strictPhoneNumbers],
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
  // The rules across rows, judged on the cells shown, as the backend
  // judges them on the answers sent.
  const totals = getColumnTotals(question, judged.columns, judged.rows);
  const duplicates = findDuplicateCells(question, judged.columns, judged.rows);
  useDropCellsHiddenByTheirRow(
    fields.name,
    keys.current,
    children,
    rowShown,
    values,
    disabled,
  );
  const rows: GroupRow[] = fields.map((name, index) => ({
    key: keys.current[index],
    name,
    shown: rowShown[index] ?? new Set(),
    required: rowRequired[index] ?? new Set(),
    requiredNow: (uuid, allValues) =>
      getRowRequiredChildren(
        question,
        getIn(allValues as object, name),
        meetsDependencies,
      ).some((child) => child.uuid === uuid),
    remove: () => {
      keys.current.splice(index, 1);
      fields.remove(index);
    },
    duplicates: Object.fromEntries(
      duplicates
        .filter((duplicate) => duplicate.row === index + 1)
        .map((duplicate) => [duplicate.column.uuid, duplicate.first]),
    ),
  }));
  return (
    <div ref={widthRef}>
      {count > 0 &&
        (asTable ? (
          <Card variant="table" bordered className={cn('mb-2', SCROLL_EDGES)}>
            <SimpleTable<GroupRow> rows={rows} rowKey="key" columns={columns} />
          </Card>
        ) : (
          <div className="mb-2 flex flex-col gap-3">
            {rows.map((row, index) => (
              <RowCard
                key={row.key}
                row={row}
                index={index}
                questions={children}
                disabled={disabled}
                strictPhoneNumbers={strictPhoneNumbers}
              />
            ))}
          </div>
        ))}
      {count > 0 && (
        <ColumnRuleNotes
          totals={totals}
          duplicates={disabled ? [] : duplicates}
          required={question.required}
        />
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
    </div>
  );
};

/**
 * The group's rules across rows under its rows: each totalled column's
 * running total against its limit, with a warning when the rows go over it
 * or, for a total that must be met exactly, do not meet it; and the answers
 * repeated in a column that must differ, in the words the backend refuses
 * them with.
 */
const ColumnRuleNotes: FC<{
  totals: ColumnTotalState[];
  duplicates: DuplicateCell[];
  /** Whether the group must be answered to submit: only then does an
   * exact total stand in the way of submitting. */
  required?: boolean;
}> = ({ totals, duplicates, required }) =>
  totals.length || duplicates.length ? (
    <div className="mb-2 flex flex-col gap-1" data-testid="group-column-rules">
      {totals.map((state) => (
        <div key={state.column.uuid}>
          <FormText variant="muted" as="div">
            {state.exact
              ? translate('{question}: {total} in total, to be exactly {max}', {
                  question: state.column.description,
                  total: state.total,
                  max: state.max,
                })
              : translate('{question}: {total} in total, at most {max}', {
                  question: state.column.description,
                  total: state.total,
                  max: state.max,
                })}
          </FormText>
          {state.over ? (
            <FormText variant="warning" as="div" role="status">
              {totalAboveMaxMessage(state)}
            </FormText>
          ) : state.short ? (
            <FormText variant="warning" as="div" role="status">
              {required
                ? translate(
                    'The rows must add up to exactly {max} to submit. A draft may be saved before then.',
                    { max: state.max },
                  )
                : translate(
                    'The rows must add up to exactly {max} for the answer to count. A draft may be saved before then.',
                    { max: state.max },
                  )}
            </FormText>
          ) : null}
        </div>
      ))}
      {duplicates.map((duplicate) => (
        <FormText
          key={`${duplicate.column.uuid}-${duplicate.row}`}
          variant="warning"
          as="div"
          role="status"
        >
          {duplicateMessage(duplicate)}
        </FormText>
      ))}
    </div>
  ) : null;

/**
 * A repeating group answered as rows, as many as the applicant adds within
 * the group's bounds: a table with a column per question while the questions
 * fit side by side, a card per row otherwise (see `fitsTable`). The value is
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
  /** Whether the form's top-level answers show a question of the group
   * (see getDependencyCheck); every question is shown without it. */
  meetsDependencies?: DependencyCheck;
}> = ({
  question,
  name,
  disabled = false,
  strictPhoneNumbers = false,
  meetsDependencies,
}) => (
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
        meetsDependencies={meetsDependencies}
      />
    )}
  </FieldArray>
);
