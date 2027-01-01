import type { Translation } from '@mdxeditor/editor';
import { translate } from 'waldur-i18n-runtime';

/** Our texts for the editor's link dialog, and for the buttons that its other
 * dialogs share with it. A button's name is the text it shows. */
const TEXTS: Record<string, (values: Record<string, any>) => string> = {
  'createLink.url': () => translate('URL'),
  'createLink.urlPlaceholder': () => 'https://...',
  'createLink.text': () => translate('Link text'),
  'createLink.textTooltip': () => translate('Link text'),
  'createLink.title': () => translate('Link title'),
  'createLink.titleTooltip': () =>
    translate('Shown when the pointer is over the link'),
  'createLink.saveTooltip': () => translate('Save'),
  'createLink.cancelTooltip': () => translate('Cancel'),
  'dialogControls.save': () => translate('Save'),
  'dialogControls.cancel': () => translate('Cancel'),
  'linkPreview.open': ({ url }) =>
    translate('Open {url} in a new window', { url }),
  'linkPreview.edit': () => translate('Edit link'),
  'linkPreview.copyToClipboard': () => translate('Copy to clipboard'),
  'linkPreview.copied': () => translate('Copied!'),
  'linkPreview.remove': () => translate('Remove link'),
};

/** The editor's `translation`: our text where there is one, or its own. */
export const editorTranslation: Translation = (
  key,
  defaultValue,
  interpolations = {},
) =>
  TEXTS[key]?.(interpolations) ??
  Object.entries(interpolations).reduce(
    (text, [name, value]) => text.replaceAll(`{{${name}}}`, String(value)),
    defaultValue,
  );
