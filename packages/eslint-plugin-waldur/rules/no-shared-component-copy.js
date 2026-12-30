/**
 * ESLint rule: a micro-app does not define a component or a hook a shared
 * package already exports.
 *
 * The portal and the micro-apps show one kind of data with one component
 * (docs/micro-apps.md, "One shared component per kind of data"). A second
 * definition under the same name is either a copy, which drifts from the
 * shared one, or another thing altogether, which its name should say.
 *
 * Only components (`PascalCase`) and hooks (`useSomething`) at the top level
 * of a file are read. Helpers and constants are left to review: about half of
 * those that share a name with an export only share the name
 * (`getRoleLabel`, `parseDuration`). A copy under another name is not found
 * either.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { packageExports } from '../lib/package-exports.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../../..');

const COMPONENT_OR_HOOK = /^(?:[A-Z]\w*[a-z]\w*|use[A-Z]\w*)$/;

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Report a component or hook that a shared package already exports',
      category: 'Best Practices',
      recommended: true,
    },
    schema: [
      {
        type: 'object',
        properties: {
          // Relative to the repository root.
          packagesDir: { type: 'string' },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      copy: '{{packages}} already exports `{{name}}`: use it, and add to it what it lacks. If this is something else, name it for what it is. See docs/micro-apps.md, "One shared component per kind of data".',
    },
  },

  create(context) {
    const { packagesDir = 'packages' } = context.options[0] ?? {};
    const shared = packageExports(path.resolve(REPO_ROOT, packagesDir));

    const check = (id) => {
      if (id?.type !== 'Identifier' || !COMPONENT_OR_HOOK.test(id.name)) return;
      const packages = shared.get(id.name);
      if (packages) {
        context.report({
          node: id,
          messageId: 'copy',
          data: { name: id.name, packages: packages.join(', ') },
        });
      }
    };

    const checkStatement = (statement) => {
      if (statement?.type === 'VariableDeclaration') {
        statement.declarations.forEach((declaration) => check(declaration.id));
      } else if (
        statement?.type === 'FunctionDeclaration' ||
        statement?.type === 'ClassDeclaration'
      ) {
        check(statement.id);
      }
    };

    return {
      Program(program) {
        for (const statement of program.body) {
          checkStatement(
            statement.type === 'ExportNamedDeclaration' ||
              statement.type === 'ExportDefaultDeclaration'
              ? statement.declaration
              : statement,
          );
        }
      },
    };
  },
};
