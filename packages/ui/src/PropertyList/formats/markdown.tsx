import { isEmptyValue } from '../../isEmptyValue';
import { SafeMarkdown } from '../../Markdown';
import { formatProp, FormattedProperty } from '../types';

/** Prose written in Markdown. */
export const formatMarkdownValue = (
  value: string | null | undefined,
): FormattedProperty | null =>
  isEmptyValue(value) || value.trim() === ''
    ? null
    : formatProp(<SafeMarkdown text={value} />, value);
