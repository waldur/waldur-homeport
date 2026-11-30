import {
  CheckCircleIcon,
  MinusCircleIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { Key, ReactNode } from 'react';

import { cn } from '../cn';

export type ResultStatus = 'done' | 'skipped' | 'failed';

export interface ResultListItem {
  key: Key;
  /** What was done: "Component: web". */
  label: ReactNode;
  status: ResultStatus;
  /** Why it was skipped or failed; a note on a done item. */
  detail?: ReactNode;
}

export interface ResultListProps {
  items: readonly ResultListItem[];
  /** What each icon says to a screen reader, already translated: "Saved",
   * "Skipped", "Failed". */
  statusLabels: Readonly<Record<ResultStatus, string>>;
  className?: string;
  'data-testid'?: string;
}

const ICONS: Record<ResultStatus, ReactNode> = {
  done: <CheckCircleIcon weight="fill" className="text-success" aria-hidden />,
  skipped: (
    <MinusCircleIcon weight="fill" className="text-tertiary" aria-hidden />
  ),
  failed: (
    <WarningCircleIcon weight="fill" className="text-danger" aria-hidden />
  ),
};

const DETAIL_CLASSES: Record<ResultStatus, string> = {
  done: 'text-tertiary',
  skipped: 'text-tertiary',
  failed: 'text-danger',
};

/**
 * What a batch did, item by item: a check for done, a dash for skipped, a
 * warning for failed, each with an optional detail under it. The icon's
 * meaning is in screen-reader text (`statusLabels`), so the outcome does not
 * rest on its colour or shape.
 */
export const ResultList = ({
  items,
  statusLabels,
  className,
  'data-testid': testId,
}: ResultListProps) => (
  <ul
    data-slot="result-list"
    data-testid={testId}
    className={cn('m-0 flex list-none flex-col gap-2 p-0', className)}
  >
    {items.map((item) => (
      <li
        key={item.key}
        data-status={item.status}
        className="flex items-start gap-2"
      >
        <span className="mt-0.5 inline-flex shrink-0">
          {ICONS[item.status]}
        </span>
        <span className="sr-only">{`${statusLabels[item.status]}: `}</span>
        <div className="min-w-0">
          <div className="text-primary">{item.label}</div>
          {Boolean(item.detail) && (
            <div className={cn('text-sm', DETAIL_CLASSES[item.status])}>
              {item.detail}
            </div>
          )}
        </div>
      </li>
    ))}
  </ul>
);
