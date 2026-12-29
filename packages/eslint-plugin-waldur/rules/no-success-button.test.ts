import { RuleTester } from 'eslint';
import { parser as tsParser } from 'typescript-eslint';
import { describe } from 'vitest';

import rule from './no-success-button.js';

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

const allow = [{ allow: ['src/orders/ReviewDialog.tsx'] }];

describe('no-success-button', () => {
  ruleTester.run('no-success-button', rule as any, {
    valid: [
      {
        code: 'const A = () => <BaseButton variant="primary" label="Save" />;',
      },
      { code: 'const A = () => <Badge variant="success">Done</Badge>;' },
      { code: 'const A = () => <AlertItem variant="success" title="t" />;' },
      {
        code: 'const A = () => <BaseButton variant="success" label="Approve" />;',
        filename: '/repo/src/orders/ReviewDialog.tsx',
        options: allow,
      },
    ],
    invalid: [
      {
        code: 'const A = () => <BaseButton variant="success" label="Reload" />;',
        errors: [{ messageId: 'successButton' }],
      },
      {
        code: 'const A = () => <SubmitButton variant="text-success" label="Login" />;',
        errors: [{ messageId: 'successButton' }],
      },
      {
        code: "const A = () => <Ui.CloseDialogButton variant={ok ? 'success' : 'tertiary'} />;",
        errors: [{ messageId: 'successButton' }],
      },
      {
        code: 'const A = () => <BaseButton variant="success" label="Approve" />;',
        filename: '/repo/src/orders/OtherDialog.tsx',
        options: allow,
        errors: [{ messageId: 'successButton' }],
      },
    ],
  });
});
