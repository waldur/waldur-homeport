import { FC, ReactNode } from 'react';

import { cn } from '../cn';
import { CopyButton } from '../CopyButton';
import { MiddleTruncate } from '../MiddleTruncate';

import { Code } from './Code';

export interface CopyableCodeProps {
  /** The text shown and copied: a checksum, a token, an identifier. */
  value?: string | null;
  /** What was copied, in words ("SHA-256"), for the copy feedback. */
  name?: string;
  /** Tooltip and accessible name of the copy icon, translated by the caller. */
  copyLabel: string;
  /** The same, after copying. */
  copiedLabel: string;
  /** Characters kept at the end when the middle is cut. Defaults to 8. */
  tailLength?: number;
  /** What shows when `value` is empty; nothing by default. */
  empty?: ReactNode;
  className?: string;
}

/**
 * A long machine value as inline code, shortened in the middle when there is
 * no room (the whole of it on hover), with an icon button that copies it.
 */
export const CopyableCode: FC<CopyableCodeProps> = ({
  value,
  name,
  copyLabel,
  copiedLabel,
  tailLength = 8,
  empty = null,
  className,
}) =>
  value ? (
    <span
      data-slot="copyable-code"
      className={cn(
        'inline-flex max-w-full min-w-0 items-center gap-1',
        className,
      )}
    >
      <Code className="ms-0 min-w-0 text-xs" title={value}>
        <MiddleTruncate text={value} tailLength={tailLength} />
      </Code>
      <CopyButton
        value={value}
        name={name}
        label={copyLabel}
        copiedLabel={copiedLabel}
        iconOnly
      />
    </span>
  ) : (
    <>{empty}</>
  );
