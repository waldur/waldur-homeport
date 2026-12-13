import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { FunctionComponent } from 'react';

import { ButtonSize, ButtonVariant, buttonVariants } from '../Button';
import { cn } from '../cn';

export interface ExternalLinkProps {
  label: string;
  url: string;
  iconless?: boolean;
  className?: string;
  buttonVariant?: ButtonVariant;
  /** Only meaningful alongside `buttonVariant`. Defaults to 'md', matching BaseButton. */
  buttonSize?: ButtonSize;
}

/**
 * A link out of the app, in a new tab, with the external-link icon first:
 * shared so the portal and the micro-apps mark it the same way.
 */
export const ExternalLink: FunctionComponent<ExternalLinkProps> = (props) => (
  <a
    href={props.url}
    target="_blank"
    rel="noopener noreferrer"
    data-slot={props.buttonVariant ? 'button-link' : undefined}
    className={cn(
      // Icon and label on one line, whether or not a CSS reset makes the
      // icon a block (the micro-apps load Tailwind's preflight).
      'inline-flex items-center gap-1',
      props.buttonVariant &&
        buttonVariants({
          variant: props.buttonVariant,
          size: props.buttonSize,
        }),
      props.className,
    )}
  >
    {!props.iconless && (
      <ArrowSquareOutIcon size={20} weight="bold" className="shrink-0" />
    )}
    {props.label}
  </a>
);
