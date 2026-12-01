import { cn } from '../cn';

export type PreSize = 'sm' | 'xs';

/** Copy props: both labels, already translated, or neither (no button). */
export type CopyLabels =
  | { copyLabel?: undefined; copiedLabel?: undefined }
  | { copyLabel: string; copiedLabel: string };

/** The monospace text of a PreBlock. */
export const preClasses = (size: PreSize, wrap: boolean) =>
  cn(
    'm-0 border-0 bg-transparent p-0 font-mono text-primary',
    size === 'xs' ? 'text-xs' : 'text-sm',
    wrap ? 'whitespace-pre-wrap wrap-anywhere' : 'whitespace-pre',
  );
