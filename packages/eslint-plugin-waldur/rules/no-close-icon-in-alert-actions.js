/**
 * ESLint rule: an AlertItem's close X goes in `onDismiss`, not `actions`.
 *
 * A floating AlertItem lays its actions out as a row under the text, for
 * labelled buttons ("Retry", "View accounts"). An icon-only X passed there
 * lands alone under the body instead of at the top right. `onDismiss` draws
 * the close X in its place, as a Toast does.
 */

const elementName = (name) => {
  if (!name) return null;
  if (name.type === 'JSXIdentifier') return name.name;
  if (name.type === 'JSXMemberExpression') return name.property.name;
  return null;
};

const findXIcon = (node) => {
  if (!node || typeof node.type !== 'string') return null;
  if (node.type === 'JSXOpeningElement' && elementName(node.name) === 'XIcon')
    return node;
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue;
    const value = node[key];
    const children = Array.isArray(value) ? value : [value];
    for (const child of children) {
      if (child && typeof child === 'object') {
        const found = findXIcon(child);
        if (found) return found;
      }
    }
  }
  return null;
};

export default {
  meta: {
    type: 'problem',
    docs: {
      description: "Put an AlertItem's close X in onDismiss, not in actions",
      recommended: true,
    },
    schema: [],
    messages: {
      closeIconInActions:
        "An X in an AlertItem's `actions` sits under the text. Pass the handler to `onDismiss`, which draws the close X at the top right.",
    },
  },
  create(context) {
    return {
      JSXAttribute(node) {
        if (node.name.name !== 'actions') return;
        if (elementName(node.parent.name) !== 'AlertItem') return;
        const icon = findXIcon(node.value);
        if (icon)
          context.report({ node: icon, messageId: 'closeIconInActions' });
      },
    };
  },
};
