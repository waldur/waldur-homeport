import { RuleTester } from 'eslint';
import { parser as tsParser } from 'typescript-eslint';
import { describe } from 'vitest';

import rule from './table-cell-one-line.js';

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

const options = [{ baseline: {} }];

describe('table-cell-one-line', () => {
  ruleTester.run('table-cell-one-line', rule as any, {
    valid: [
      // One line.
      {
        code: "const c = { title: 'Name', render: ({ row }) => <>{row.name}</> };",
        options,
      },
      // A name with its email under it.
      {
        code: `const c = { title: 'User', render: ({ row }) => (
          <div className="flex flex-col"><span>{row.name}</span><span className="text-quaternary">{row.email}</span></div>
        ) };`,
        options,
      },
      // Not a column: 12px text elsewhere is not this rule's.
      {
        code: 'const A = () => <small className="text-xs">x</small>;',
        options,
      },
      // A name with the email under it, under another field name.
      {
        code: `const c = { title: 'User', render: ({ row }) => (
          <div className="flex flex-col"><span>{row.full_name}</span><span>{row.user_email}</span></div>
        ) };`,
        options,
      },
      // A story's meta has a title and a render too.
      {
        code: 'export default { title: \'Bar\', render: () => <div className="flex flex-col text-xs" /> };',
        filename: 'packages/ui/src/Bar/Bar.stories.tsx',
        options,
      },
      // Within the file's baseline count.
      {
        code: 'const c = { title: \'A\', render: () => <span className="text-xs">x</span> };',
        filename: 'src/a.tsx',
        options: [{ baseline: { 'src/a.tsx': 1 } }],
      },
    ],
    invalid: [
      {
        code: 'const c = { title: \'A\', render: () => <span className="text-quaternary text-xs">x</span> };',
        options,
        errors: [{ messageId: 'smallText' }],
      },
      {
        code: `const c = { title: 'Proposal', render: ({ row }) => (
          <div className="flex flex-col"><span>{row.name}</span><span>{row.slug}</span></div>
        ) };`,
        options,
        errors: [{ messageId: 'secondLine' }],
      },
      {
        code: "const c = { title: 'A', render: ({ row }) => <>{row.a}<br />{row.b}</> };",
        options,
        errors: [{ messageId: 'secondLine' }],
      },
      {
        code: "const c = { title: 'A', render: () => <span className={classNames('block', 'text-xs')}>x</span> };",
        options,
        errors: [{ messageId: 'smallText' }],
      },
      // A field that merely mentions email is not the name + email stack.
      {
        code: `const c = { title: 'Mail', render: ({ row }) => (
          <div className="flex flex-col"><span>{row.subject}</span><span>{row.email_status}</span></div>
        ) };`,
        options,
        errors: [{ messageId: 'secondLine' }],
      },
      {
        code: "const c = { title: 'Mail', render: ({ row }) => <>{translate('Email sent')}<br />{row.when}</> };",
        options,
        errors: [{ messageId: 'secondLine' }],
      },
      // Variant and important prefixes.
      {
        code: 'const c = { title: \'A\', render: () => <span className="sm:text-xs">x</span> };',
        options,
        errors: [{ messageId: 'smallText' }],
      },
      {
        code: 'const c = { title: \'A\', render: () => <div className="md:flex-col"><span>a</span><span>b</span></div> };',
        options,
        errors: [{ messageId: 'secondLine' }],
      },
      // Either side of a logical expression.
      {
        code: "const c = { title: 'A', render: ({ row }) => <span className={row.className || 'text-xs'}>x</span> };",
        options,
        errors: [{ messageId: 'smallText' }],
      },
    ],
  });
});
