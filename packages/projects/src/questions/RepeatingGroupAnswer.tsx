import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { renderFieldOrDash, SimpleTable } from 'waldur-table';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { AnswerValue } from './AnswerValue';
import { DependencyCheck } from './questionDependencies';
import {
  fitsTable,
  getRowShownChildren,
  getShownChildren,
  RepeatingGroupChild,
  RepeatingGroupQuestion,
  Row,
} from './RepeatingGroupField';

const isBlank = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/** A cell's answer as its question's type reads it (see AnswerValue), or
 * nothing for a blank cell: the table and the card show their own dash. */
const cellValue = (child: RepeatingGroupChild, value: unknown) =>
  isBlank(value) ? undefined : <AnswerValue question={child} value={value} />;

/** A repeating group's saved rows, read-only: a column per question while
 * the questions fit side by side, as the form lays them out, and a card per
 * row of labelled answers otherwise. Each answer reads as it would outside a
 * group: a file downloads, a date is the reader's locale's. A question the
 * top-level answers hide is left out, its kept answers with it, where the
 * reader has those answers (`meetsDependencies`), and so is one a row's own
 * answers hide in it. */
export const RepeatingGroupAnswer: FC<{
  question: RepeatingGroupQuestion;
  rows: unknown;
  meetsDependencies?: DependencyCheck;
}> = ({ question, rows, meetsDependencies }) => {
  const children = getShownChildren(question, meetsDependencies);
  if (!Array.isArray(rows) || !rows.length) {
    return <>{translate('N/A')}</>;
  }
  const rowShown = rows.map(
    (row) => new Set(getRowShownChildren(question, row, meetsDependencies)),
  );
  if (!fitsTable(children)) {
    return (
      <div className="flex flex-col gap-3">
        {rows.map((row, index) => {
          const title = translate('Row {number}', { number: index + 1 });
          return (
            <Card
              key={index}
              bordered
              size="sm"
              role="group"
              aria-label={title}
            >
              <CardHeader>
                <CardTitle as="div">{title}</CardTitle>
              </CardHeader>
              <CardContent>
                {/* A property sheet: a blank answer shows as a dash. Its
                    labels take at most their share of a narrow card, beside
                    an app's panel, so the answers keep room to read. */}
                <PropertyList termWidth="200px" hideActions>
                  {children
                    .filter((child) => rowShown[index].has(child))
                    .map((child) => (
                      <PropertyItem
                        key={child.uuid}
                        label={child.description}
                        value={cellValue(child, row?.[child.uuid])}
                      />
                    ))}
                </PropertyList>
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  }
  return (
    <Card variant="table" bordered>
      <SimpleTable<{ key: number; row: Row }>
        rows={rows.map((row, index) => ({ key: index, row }))}
        rowKey="key"
        columns={children
          .filter((child) => rowShown.some((shown) => shown.has(child)))
          .map((child) => ({
            title: child.description,
            render: ({ row }) =>
              renderFieldOrDash(
                rowShown[row.key].has(child)
                  ? cellValue(child, row.row?.[child.uuid])
                  : undefined,
              ),
          }))}
      />
    </Card>
  );
};
