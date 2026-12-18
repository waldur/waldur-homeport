import { FC } from 'react';

/** Lines of math, monospace, as they would be written by hand. */
export const Formula: FC<{ lines: string[]; testId?: string }> = ({
  lines,
  testId,
}) => (
  <pre
    className="mb-0 rounded-md bg-secondary p-3 font-mono text-sm text-primary whitespace-pre-wrap"
    data-testid={testId}
  >
    {lines.join('\n')}
  </pre>
);
