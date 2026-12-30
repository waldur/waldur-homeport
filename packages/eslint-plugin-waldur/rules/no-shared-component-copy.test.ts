import { RuleTester } from 'eslint';
import { parser as tsParser } from 'typescript-eslint';
import { describe } from 'vitest';

import rule from './no-shared-component-copy.js';

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tsParser,
    parserOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      ecmaFeatures: { jsx: true },
    },
  },
});

const copyOf = (name: string, packages: string) => ({
  messageId: 'copy',
  data: { name, packages },
});

// Read against the real packages, so a rename there shows up here.
describe('no-shared-component-copy', () => {
  ruleTester.run('no-shared-component-copy', rule as any, {
    valid: [
      // Using or passing on the shared one.
      { code: "import { StatusBadge } from 'waldur-ui';" },
      { code: "export { StatusBadge } from 'waldur-ui';" },
      { code: 'const StageBadge = () => <StatusBadge status="done" />;' },
      // A local of a component is not a second definition.
      {
        code: 'const SiteList = () => { const Badge = icons.a; return <Badge />; };',
      },
      // Helpers and constants are left to review.
      { code: 'const parseDuration = (value) => Number(value);' },
      { code: "const DASH = '—';" },
      // A type is no component.
      { code: 'interface StatusBadge { status: string }' },
    ],
    invalid: [
      {
        code: 'const StatusBadge = () => <span />;',
        errors: [copyOf('StatusBadge', 'waldur-ui')],
      },
      {
        code: 'export function useNow() { return 1; }',
        errors: [copyOf('useNow', 'waldur-ui')],
      },
      {
        code: 'export default function StatusBadge() { return null; }',
        errors: [copyOf('StatusBadge', 'waldur-ui')],
      },
      // Exported by `export *` in the package's index.
      {
        code: 'export const DisabledStepBadge = () => null;',
        errors: [copyOf('DisabledStepBadge', 'waldur-ui')],
      },
      {
        code: 'const StepContributionsTable = () => null;',
        errors: [copyOf('StepContributionsTable', 'waldur-proposals')],
      },
    ],
  });
});
