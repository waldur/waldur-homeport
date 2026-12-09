import { RuleTester } from 'eslint';
import { parser as tsParser } from 'typescript-eslint';
import { describe } from 'vitest';

import rule from './no-close-icon-in-alert-actions.js';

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

describe('no-close-icon-in-alert-actions', () => {
  ruleTester.run('no-close-icon-in-alert-actions', rule as any, {
    valid: [
      {
        code: 'const A = () => <AlertItem title="t" onDismiss={close} actions={<BaseButton label="Retry" />} />;',
      },
      {
        code: 'const A = () => <Toast><button><XIcon /></button></Toast>;',
      },
    ],
    invalid: [
      {
        code: 'const A = () => <AlertItem title="t" actions={<BaseButton iconNode={<XIcon weight="bold" />} onClick={close} />} />;',
        errors: [{ messageId: 'closeIconInActions' }],
      },
      {
        code: 'const A = () => <AlertItem title="t" actions={<>{ok && <Ok />}<BaseButton iconNode={<XIcon />} /></>} />;',
        errors: [{ messageId: 'closeIconInActions' }],
      },
    ],
  });
});
