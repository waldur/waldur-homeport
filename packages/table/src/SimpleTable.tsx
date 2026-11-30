import {
  cn,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from 'waldur-ui';

import { Column } from './types';

// The main Table's cell box: 44px rows, 10px gutters. A cell's height is a
// minimum, so a one-line row stays 44px while the vertical padding keeps
// wrapped text and tall controls off the row lines.
const cell = 'h-[44px] px-2.5 py-1.5 align-middle';

/**
 * A short list of rows already in memory, with the main table's look but none
 * of its fetching, paging, sorting or filters.
 */
export const SimpleTable = <T = any,>({
  columns,
  rows,
  rowKey = 'uuid',
  rowClassName,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey?: string;
  /** Extra classes for a row, e.g. the band of a group heading row. */
  rowClassName?: (row: T) => string | undefined;
}) => (
  <Table>
    <TableHeader>
      <TableRow className="bg-secondary border-divider last:border-b hover:bg-secondary">
        {columns.map((column, index) => (
          <TableHead
            key={index}
            className={cn(
              cell,
              'text-xs font-medium text-quaternary whitespace-nowrap',
              column.headerClassName,
            )}
          >
            {column.title}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
    <TableBody>
      {(rows || []).map((row, rowIndex) => (
        <TableRow
          key={row[rowKey as string] || rowIndex}
          className={cn(
            'border-divider hover:bg-transparent',
            rowClassName?.(row),
          )}
        >
          {columns.map((column, colIndex) => (
            <TableCell
              key={colIndex}
              // The first column names the row: primary text, the rest muted.
              className={cn(
                cell,
                'text-quaternary first:text-primary',
                column.className,
              )}
            >
              <column.render row={row} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </TableBody>
  </Table>
);
