import { ReactNode } from 'react';
import { formatDateTime, parseDate, translate } from 'waldur-i18n-runtime';
import { Code, FormattedProperty } from 'waldur-ui';

import { formatFileSize } from './fileSize';

/**
 * The few typed property values the bucket and object details show, drawn
 * as the portal's `propVal` draws them; that one lives in the portal, with
 * formats this package has no use for.
 */
const formatted = (node: ReactNode, text: string): FormattedProperty => ({
  __isFormattedProperty: true,
  node,
  text,
});

const isBlank = (value: unknown) =>
  value === null || value === undefined || value === '';

export const propertyValue = {
  /** Items in a row, or one under another with `display: 'stack'`. */
  list: (
    items: (string | null | undefined)[] | null | undefined,
    { display = 'inline' }: { display?: 'inline' | 'stack' } = {},
  ): FormattedProperty | null => {
    const shown = (items ?? []).filter(
      (item): item is string => !isBlank(item),
    );
    if (!shown.length) return null;
    const node =
      display === 'stack' ? (
        <span className="flex flex-col gap-1">
          {shown.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </span>
      ) : (
        shown.join(', ')
      );
    return formatted(node, shown.join(', '));
  },

  /** Structured data as it is: a policy, a rule. */
  json: (value: unknown): FormattedProperty | null => {
    if (
      isBlank(value) ||
      (typeof value === 'object' && !Object.keys(value as object).length)
    ) {
      return null;
    }
    const text = JSON.stringify(value, null, 2);
    return formatted(
      <pre className="mb-0 text-xs whitespace-pre-wrap">{text}</pre>,
      text,
    );
  },

  fileSize: (bytes?: number | null): FormattedProperty | null => {
    const text = formatFileSize(bytes);
    return text === null
      ? null
      : formatted(
          <data value={bytes} className="tabular-nums">
            {text}
          </data>,
          text,
        );
  },

  date: (value?: string | null): FormattedProperty | null => {
    if (isBlank(value) || !parseDate(value).isValid) return null;
    const text = formatDateTime(value);
    return formatted(
      <time dateTime={parseDate(value).toISO()}>{text}</time>,
      text,
    );
  },

  code: (value?: string | null): FormattedProperty | null =>
    isBlank(value) ? null : formatted(<Code>{value}</Code>, String(value)),

  boolean: (value?: boolean | null): FormattedProperty | null => {
    if (value === null || value === undefined) return null;
    const word = value ? translate('Yes') : translate('No');
    return formatted(word, word);
  },
};
