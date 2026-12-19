/**
 * A table cell holds one line of 14px text.
 *
 * In a column's `render` (an object with `title` and `render`, as `Column`
 * definitions are):
 * - no 12px text (`text-xs`): a description under a value is the cell's own
 *   size, `text-quaternary` at most;
 * - no second line (`flex-col`, `<br />`) except a person's name with the
 *   email under it, the one stack the app keeps. A render that reads an email
 *   field (`row.email`, `row.user_email`, `user.contactEmail`) is taken to be
 *   that stack.
 *
 * Classes count with a variant or important prefix too (`sm:text-xs`,
 * `!text-xs`). Storybook files are skipped: a story's meta also has `title`
 * and `render`.
 *
 * Existing cells are counted per file in
 * scripts/table-cell-text.baseline.json; a file is reported only once it has
 * more than its count. `yarn table-cells:check` (CI) fails when a file has
 * more or fewer than its count; after fixing a cell, `yarn table-cells:save`
 * lowers it.
 *
 * Options: `{ baseline: { [repoPath]: count } }` replaces the baseline file
 * (tests).
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
const BASELINE = path.join(repoRoot, 'scripts/table-cell-text.baseline.json');

let baselineFile;
const readBaseline = () =>
  (baselineFile ??= existsSync(BASELINE)
    ? JSON.parse(readFileSync(BASELINE, 'utf8'))
    : {});

// A class, alone or after a variant (`sm:`) or important (`!`) prefix.
const SMALL_TEXT = /(?:^|[\s:!])text-xs(?=\s|$)/;
const STACK = /(?:^|[\s:!])flex-col(?=\s|$)/;
const EMAIL_FIELD = /^(?:email|.+_email|.+Email)$/;
const STORY = /\.stories\.[jt]sx?$/;

const propertyName = (property) =>
  property.type === 'Property' && !property.computed
    ? (property.key.name ?? property.key.value)
    : null;

const isColumn = (node) => {
  const names = node.properties.map(propertyName);
  return names.includes('title') && names.includes('render');
};

/** The string pieces of a className value: literals, templates, cx() args. */
const classStrings = (node, out = []) => {
  if (!node) return out;
  switch (node.type) {
    case 'Literal':
      if (typeof node.value === 'string') out.push(node.value);
      break;
    case 'TemplateLiteral':
      node.quasis.forEach((quasi) => out.push(quasi.value.cooked ?? ''));
      node.expressions.forEach((expression) => classStrings(expression, out));
      break;
    case 'JSXExpressionContainer':
      classStrings(node.expression, out);
      break;
    case 'CallExpression':
      node.arguments.forEach((argument) => classStrings(argument, out));
      break;
    case 'LogicalExpression':
      classStrings(node.left, out);
      classStrings(node.right, out);
      break;
    case 'ConditionalExpression':
      classStrings(node.consequent, out);
      classStrings(node.alternate, out);
      break;
    case 'ObjectExpression':
      node.properties.forEach((property) => {
        if (property.type === 'Property') {
          if (property.key.type === 'Literal') out.push(property.key.value);
          if (property.key.type === 'Identifier' && !property.computed)
            out.push(property.key.name);
        }
      });
      break;
    case 'ArrayExpression':
      node.elements.forEach((element) => classStrings(element, out));
      break;
  }
  return out;
};

/** Whether the render reads an email field, as in `row.email`. */
const readsEmailField = (node) => {
  if (!node || typeof node.type !== 'string') return false;
  if (
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.property.type === 'Identifier' &&
    EMAIL_FIELD.test(node.property.name)
  )
    return true;
  return Object.keys(node).some((key) => {
    if (key === 'parent') return false;
    const child = node[key];
    return Array.isArray(child)
      ? child.some(readsEmailField)
      : readsEmailField(child);
  });
};

export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Keep a table cell to one line of 14px text: no text-xs, no second line but a name with its email',
    },
    schema: [
      {
        type: 'object',
        properties: { baseline: { type: 'object' } },
        additionalProperties: false,
      },
    ],
    messages: {
      smallText:
        'No 12px text in a table cell: a description under a value is 14px text-quaternary (docs/table/column-setup.md → "One line per cell").',
      secondLine:
        'One line per table cell: a second line is kept only for a person’s email under their name. Drop it, or give the value its own column (docs/table/column-setup.md → "One line per cell").',
    },
  },

  create(context) {
    const file = path
      .relative(repoRoot, context.filename)
      .split(path.sep)
      .join('/');
    if (STORY.test(file)) return {};
    const baseline = context.options[0]?.baseline ?? readBaseline();
    const allowed = baseline[file] ?? 0;
    const found = [];

    const checkRender = (render) => {
      const readsEmail = readsEmailField(render);
      const visit = (node) => {
        if (!node || typeof node.type !== 'string') return;
        if (node.type === 'JSXAttribute' && node.name.name === 'className') {
          const classes = classStrings(node.value).join(' ');
          if (SMALL_TEXT.test(classes))
            found.push({ node, messageId: 'smallText' });
          if (STACK.test(classes) && !readsEmail)
            found.push({ node, messageId: 'secondLine' });
        }
        if (
          node.type === 'JSXElement' &&
          node.openingElement.name.name === 'br' &&
          !readsEmail
        )
          found.push({ node, messageId: 'secondLine' });
        for (const key of Object.keys(node)) {
          if (key === 'parent') continue;
          const child = node[key];
          if (Array.isArray(child)) child.forEach(visit);
          else if (child && typeof child.type === 'string') visit(child);
        }
      };
      visit(render);
    };

    return {
      ObjectExpression(node) {
        if (!isColumn(node)) return;
        const render = node.properties.find(
          (property) => propertyName(property) === 'render',
        );
        checkRender(render.value);
      },
      'Program:exit'() {
        if (found.length <= allowed) return;
        found.forEach((report) => context.report(report));
      },
    };
  },
};
