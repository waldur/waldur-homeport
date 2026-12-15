import { FC } from 'react';

import {
  DependencyCheck,
  fitsTable,
  getRowShownChildren,
  getShownChildren,
  RepeatingGroupChild,
  RepeatingGroupQuestion,
  RepeatingGroupRow as Row,
} from 'waldur-projects';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { translate } from '@/i18n';
import { AnswerValue } from '@/project/metadata/AnswerValue';
import { SimpleTable } from '@/table/SimpleTable';
import { renderFieldOrDash } from '@/table/utils';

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
                {/* A property sheet: a blank answer shows as a dash. */}
                <PropertyList>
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
