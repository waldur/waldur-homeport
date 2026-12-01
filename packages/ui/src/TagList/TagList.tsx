import { Key, ReactNode } from 'react';
import { getDateLocale } from 'waldur-i18n-runtime';

import { Badge } from '../Badge';
import { LinkButton } from '../Button';
import { cn } from '../cn';
import { Popover, PopoverContent, PopoverTrigger } from '../Popover';
import { Tag } from '../Tag';
import { Tooltip } from '../Tooltip';

export interface TagListItem {
  key: Key;
  /** What the tag shows: text, or a node (a link, a badge). */
  label: ReactNode;
  /** The item as plain text, for the overflow tooltip and screen readers,
   * when `label` is not a string. */
  text?: string;
}

export interface TagListProps {
  /** A string is its own key and text. */
  items: readonly (string | TagListItem)[];
  /** How many items show before "+N". Defaults to 3. */
  max?: number;
  size?: 'sm' | 'lg';
  /**
   * Where the hidden items are listed: `tooltip` (default) as text on hover
   * and focus; `popover` as the items themselves, on click, for items that
   * are links or that a tooltip's text would not do justice.
   */
  overflow?: 'tooltip' | 'popover';
  /** The overflow trigger's text, already translated: `+${n}` or
   * "+{count} more". */
  moreLabel(count: number): string;
  /** The trigger's accessible name when its text alone does not say what is
   * hidden. Gets the hidden items as one list in words ("A, B and C"), so it
   * can name them. Defaults to `moreLabel`. */
  moreAriaLabel?(count: number, hiddenText: string): string;
  /** How the trigger is drawn, to look like the items beside it: a `Tag`
   * (default) beside tags, an outline neutral `Badge` beside badges, or a
   * `LinkButton` text link beside items that are plain text. */
  moreAs?: 'tag' | 'badge' | 'link';
  /** Draws one item; a `Tag` of `size` by default. */
  renderItem?(item: TagListItem): ReactNode;
  className?: string;
  'data-testid'?: string;
}

const toItem = (item: string | TagListItem): TagListItem =>
  typeof item === 'string' ? { key: item, label: item, text: item } : item;

const textOf = (item: TagListItem) =>
  item.text ??
  (typeof item.label === 'string' || typeof item.label === 'number'
    ? String(item.label)
    : '');

/** "a, b and c" in the UI's language. */
const joinTexts = (texts: string[]) =>
  new Intl.ListFormat(getDateLocale(), {
    style: 'long',
    type: 'conjunction',
  }).format(texts);

/**
 * A few items as tags, the rest behind a "+N" button. The button is a real,
 * focusable button: with `overflow="tooltip"` its tooltip lists the hidden
 * items, with `overflow="popover"` it opens them in a popover. The hidden
 * items are also in screen-reader-only text after it, so they reach a reader
 * that never hovers or opens the popover.
 *
 * `relative` keeps the list above a card's overlay link (`StatCard`), so the
 * trigger stays reachable by the pointer.
 */
export const TagList = ({
  items,
  max = 3,
  size,
  overflow = 'tooltip',
  moreLabel,
  moreAriaLabel,
  moreAs = 'tag',
  renderItem,
  className,
  'data-testid': testId,
}: TagListProps) => {
  if (!items.length) return null;
  const all = items.map(toItem);
  const shown = all.slice(0, Math.max(0, max));
  const hidden = all.slice(shown.length);
  const draw =
    renderItem ?? ((item: TagListItem) => <Tag size={size}>{item.label}</Tag>);
  const hiddenText = joinTexts(hidden.map(textOf).filter(Boolean));

  const triggerName = moreAriaLabel
    ? moreAriaLabel(hidden.length, hiddenText)
    : moreLabel(hidden.length);
  const trigger =
    moreAs === 'link' ? (
      <LinkButton aria-label={triggerName}>
        {moreLabel(hidden.length)}
      </LinkButton>
    ) : moreAs === 'badge' ? (
      <Badge
        as="button"
        variant="neutral"
        size={size}
        tone="outline"
        aria-label={triggerName}
      >
        {moreLabel(hidden.length)}
      </Badge>
    ) : (
      <Tag
        as="button"
        size={size}
        className="text-tertiary"
        aria-label={triggerName}
      >
        {moreLabel(hidden.length)}
      </Tag>
    );

  return (
    <span
      role="list"
      className={cn('relative flex flex-wrap items-center gap-1', className)}
      data-slot="tag-list"
      data-testid={testId}
    >
      {shown.map((item) => (
        <span role="listitem" key={item.key} className="inline-flex">
          {draw(item)}
        </span>
      ))}
      {hidden.length > 0 && (
        <span role="listitem" className="inline-flex">
          {overflow === 'popover' ? (
            <Popover>
              <PopoverTrigger asChild>{trigger}</PopoverTrigger>
              <PopoverContent
                align="start"
                className="flex max-w-80 flex-wrap gap-1 p-3"
              >
                {hidden.map((item) => (
                  <span key={item.key} className="inline-flex">
                    {draw(item)}
                  </span>
                ))}
              </PopoverContent>
            </Popover>
          ) : (
            <Tooltip label={hiddenText}>{trigger}</Tooltip>
          )}
          {hiddenText && <span className="sr-only">{hiddenText}</span>}
        </span>
      )}
    </span>
  );
};
