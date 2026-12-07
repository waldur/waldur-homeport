import { translate } from 'waldur-i18n-runtime';

const cssEscape = (value: string) =>
  globalThis.CSS?.escape ? CSS.escape(value) : value.replace(/"/g, '\\"');

const isUnique = (selector: string) => {
  try {
    return document.querySelectorAll(selector).length === 1;
  } catch {
    return false;
  }
};

// Generated ids (React's useId, Radix) change between page loads.
const isStableId = (id: string) => id && !/[:«»]|^radix-|\d{4,}/.test(id);

const structuralPath = (element: Element) => {
  const parts: string[] = [];
  let node: Element | null = element;
  while (node && node !== document.body && parts.length < 12) {
    const parent = node.parentElement;
    const tag = node.tagName.toLowerCase();
    const siblings = parent
      ? Array.from(parent.children).filter(
          (child) => child.tagName === node.tagName,
        )
      : [];
    parts.unshift(
      siblings.length > 1
        ? `${tag}:nth-of-type(${siblings.indexOf(node) + 1})`
        : tag,
    );
    const selector = parts.join(' > ');
    if (isUnique(selector)) return selector;
    node = parent;
  }
  // The page itself (body or html) was picked: name it by its tag.
  return parts.join(' > ') || element.tagName.toLowerCase();
};

/**
 * A selector staff can use to find the same element after reloading the page:
 * a test id, a stable id, the role and accessible name, then a short
 * structural path.
 */
export const getStableSelector = (element: Element): string => {
  const testId = element.getAttribute('data-testid');
  if (testId) {
    const selector = `[data-testid="${cssEscape(testId)}"]`;
    if (isUnique(selector)) return selector;
  }
  if (isStableId(element.id)) {
    const selector = `#${cssEscape(element.id)}`;
    if (isUnique(selector)) return selector;
  }
  const role = element.getAttribute('role') ?? element.tagName.toLowerCase();
  const name = element.getAttribute('aria-label');
  if (name) {
    const selector = `${element.getAttribute('role') ? `[role="${role}"]` : role}[aria-label="${cssEscape(name)}"]`;
    if (isUnique(selector)) return selector;
  }
  return structuralPath(element);
};

// The element's kind, after its words: “Save changes” button.
const KINDS: Record<string, (name: string) => string> = {
  button: (name) => translate('“{name}” button', { name }),
  a: (name) => translate('“{name}” link', { name }),
  input: (name) => translate('“{name}” field', { name }),
  textarea: (name) => translate('“{name}” field', { name }),
  select: (name) => translate('“{name}” field', { name }),
  img: (name) => translate('“{name}” image', { name }),
  table: (name) => translate('“{name}” table', { name }),
  h1: (name) => translate('“{name}” heading', { name }),
  h2: (name) => translate('“{name}” heading', { name }),
  h3: (name) => translate('“{name}” heading', { name }),
};

// Text that is safe to put in a report: whatever the screenshot would
// black out (secret fields and values) is left out.
const SECRET = '[data-feedback-mask], input[type="password"]';
// A field's text is what was typed into it (a textarea's) or every option
// (a select's), never its name.
const FIELDS = 'input, textarea, select';
const safeText = (node: Element) => {
  if (node.closest(SECRET) || node.matches(FIELDS)) return '';
  const copy = node.cloneNode(true) as Element;
  copy
    .querySelectorAll(`${SECRET}, ${FIELDS}`)
    .forEach((secret) => secret.remove());
  return copy.textContent ?? '';
};

const CONTROLS = 'button, a, input, textarea, select, [role="button"]';
const HEADINGS =
  'h1, h2, h3, h4, h5, h6, legend, label, [data-slot="card-title"]';

/**
 * The picked element as the user knows it: the words on it and its kind,
 * such as “Save changes” button. Uses the nearest button, link or field
 * around the click, then the element's own text.
 */
export const getElementLabel = (element: Element): string => {
  const control = element.closest(CONTROLS);
  // A section is named by its heading: “API token” section. Its whole text
  // runs every label and value together.
  if (!control) {
    const ownName = element.getAttribute('aria-label');
    const heading = element.matches(HEADINGS)
      ? element
      : element.querySelector(HEADINGS);
    const title = (ownName ?? (heading ? safeText(heading) : ''))
      .replace(/\s+/g, ' ')
      .trim();
    if (title) {
      const short = title.length > 40 ? `${title.slice(0, 40)}…` : title;
      return translate('“{name}” section', { name: short });
    }
    return translate('Part of the page');
  }
  const tag =
    control.getAttribute('role') === 'button'
      ? 'button'
      : control.tagName.toLowerCase();
  // A field is named by its <label>.
  const fieldLabel = (control as HTMLInputElement).labels?.[0];
  const name = (
    control.getAttribute('aria-label') ??
    control.getAttribute('placeholder') ??
    control.getAttribute('alt') ??
    safeText(fieldLabel ?? control)
  )
    .replace(/\s+/g, ' ')
    .trim();
  const short = name.length > 40 ? `${name.slice(0, 40)}…` : name;
  if (!short) return translate('Part of the page');
  return KINDS[tag]?.(short) ?? `“${short}”`;
};
