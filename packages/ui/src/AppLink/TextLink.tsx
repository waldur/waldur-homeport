import { FC } from 'react';

import { cn } from '../cn';

import { AppLink, AppLinkProps } from './AppLink';

export type TextLinkTone = 'brand' | 'muted';

const TONE_CLASSES: Record<TextLinkTone, string> = {
  brand: 'text-brand',
  muted: 'text-tertiary hover:text-secondary',
};

export interface TextLinkProps extends AppLinkProps {
  /** `brand` (default) for a link in running text or a table cell; `muted`
   * for a quiet one, such as a page's context line. */
  tone?: TextLinkTone;
}

/**
 * A link in text: an `AppLink`, so the nearest `LinkProvider` routes it,
 * coloured and underlined on hover. For an app without global link styles
 * (every micro-app), instead of repeating the classes at each link.
 */
export const TextLink: FC<TextLinkProps> = ({
  tone = 'brand',
  className,
  ...props
}) => (
  <AppLink
    {...props}
    className={cn(
      'transition-colors hover:underline focus-visible:outline-brand',
      TONE_CLASSES[tone],
      className,
    )}
  />
);
