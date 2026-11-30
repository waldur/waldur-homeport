import { HTMLAttributes, ReactNode } from 'react';

import { cn } from '../cn';
import { CopyButton } from '../CopyButton';

import { CopyLabels, preClasses, PreSize } from './preStyles';

export type PreBlockProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> &
  CopyLabels & {
    /** The text, one string a line. Takes precedence over `children`. */
    lines?: readonly string[];
    /** The text, when not given as `lines`. */
    children?: ReactNode;
    /** `sm` (default) for text read alongside a dialog's prose, `xs` for raw
     * data. */
    size?: PreSize;
    /** What the copy button copies, when `children` is not a string. */
    copyValue?: string;
  } & (
    | {
        /** Wrap long lines (default). */
        wrap?: true;
        label?: never;
      }
    | {
        /** Off, a long line scrolls sideways and the block takes focus, so
         * the keyboard can scroll it; it is then a region named `label`. */
        wrap: false;
        /** The scrolling region's accessible name, already translated. */
        label: string;
      }
  );

/**
 * Several lines of monospace text, kept as written, on a tinted block: a
 * formula worked out by hand, a log line, a snippet of raw data. With
 * `copyLabel` and `copiedLabel` a copy button sits in its top-right corner.
 *
 * Named PreBlock, not CodeBlock: HomePort's `@/core/CodeBlock` draws shell
 * commands (a `$` prompt, continuation lines), which this does not. For a
 * value inside running text, use `Code`.
 */
export const PreBlock = ({
  lines,
  children,
  size = 'sm',
  wrap = true,
  copyLabel,
  copiedLabel,
  copyValue,
  label,
  className,
  ...props
}: PreBlockProps) => {
  const text = lines ? lines.join('\n') : children;
  const copied =
    copyValue ?? (typeof text === 'string' ? text : undefined) ?? '';
  const copyable = copyLabel !== undefined && copied !== '';
  return (
    <div
      data-slot="pre-block"
      // Unwrapped text scrolls sideways: the box takes focus, so the
      // keyboard can scroll it too, and is a named region, so what has
      // focus is announced.
      tabIndex={wrap ? undefined : 0}
      role={wrap ? undefined : 'region'}
      aria-label={wrap ? undefined : label}
      className={cn(
        'relative rounded-md bg-secondary p-3',
        copyable && 'pe-12',
        !wrap && 'overflow-x-auto',
        className,
      )}
      {...props}
    >
      <pre className={preClasses(size, wrap)}>{text}</pre>
      {copyable && (
        <CopyButton
          value={copied}
          label={copyLabel}
          copiedLabel={copiedLabel}
          iconOnly
          className="absolute top-2 right-2"
        />
      )}
    </div>
  );
};
