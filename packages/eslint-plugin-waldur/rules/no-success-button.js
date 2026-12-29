/**
 * ESLint rule: a green `success` / `text-success` button is only for Approve
 * or Accept beside its Reject or Decline.
 *
 * A deployment can set any brand colour, and with a pink or red one a
 * primary Approve looks almost like Reject, so green is kept for that pair.
 * Anywhere else it is one more colour competing with the primary button.
 * The files that hold such a pair are listed in the `allow` option.
 */

const SUCCESS_VARIANTS = new Set(['success', 'text-success']);

const elementName = (name) => {
  if (!name) return null;
  if (name.type === 'JSXIdentifier') return name.name;
  if (name.type === 'JSXMemberExpression') return name.property.name;
  return null;
};

const isButton = (name) => Boolean(name) && /Button$/.test(name);

// The string literals a `variant` value can take: a plain string, or either
// branch of a ternary or `&&`/`||`.
const literals = (node) => {
  if (!node) return [];
  switch (node.type) {
    case 'Literal':
      return typeof node.value === 'string' ? [node] : [];
    case 'JSXExpressionContainer':
      return literals(node.expression);
    case 'ConditionalExpression':
      return [...literals(node.consequent), ...literals(node.alternate)];
    case 'LogicalExpression':
      return [...literals(node.left), ...literals(node.right)];
    case 'TemplateLiteral':
      return node.expressions.length === 0 ? [node] : [];
    default:
      return [];
  }
};

const literalValue = (node) =>
  node.type === 'TemplateLiteral' ? node.quasis[0].value.cooked : node.value;

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Use a green success button only for Approve or Accept beside Reject',
      recommended: true,
    },
    schema: [
      {
        type: 'object',
        properties: {
          allow: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      successButton:
        'A green `{{variant}}` button is only for Approve or Accept beside Reject or Decline. Use `primary` for the main action (the default of SubmitButton), `secondary` for one repeated in every row, or `tertiary` for a minor one. If this is such a pair, add the file to the `allow` list of waldur-custom/no-success-button.',
    },
  },
  create(context) {
    const allow = context.options[0]?.allow ?? [];
    const filename = context.filename.replace(/\\/g, '/');
    if (allow.some((path) => filename.endsWith(path))) return {};
    return {
      JSXAttribute(node) {
        if (node.name.name !== 'variant') return;
        if (!isButton(elementName(node.parent.name))) return;
        for (const literal of literals(node.value)) {
          const variant = literalValue(literal);
          if (SUCCESS_VARIANTS.has(variant))
            context.report({
              node: literal,
              messageId: 'successButton',
              data: { variant },
            });
        }
      },
    };
  },
};
