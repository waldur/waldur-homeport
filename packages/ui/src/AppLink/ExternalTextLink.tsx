import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { FC, ReactNode } from 'react';

import { buttonVariants } from '../Button/BaseButton';
import { cn } from '../cn';

export interface ExternalTextLinkProps {
  /** An absolute URL outside the app, such as the resource in the portal. */
  href: string;
  children: ReactNode;
  className?: string;
}

/**
 * A link out of the app, in a new tab: the library's link-style button
 * (`text-primary`) with the out-arrow before its label, at the height of the
 * header actions beside it. The one way every micro-app links to the portal.
 */
export const ExternalTextLink: FC<ExternalTextLinkProps> = ({
  href,
  children,
  className,
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className={cn(
      buttonVariants({ variant: 'text-primary', size: 'lg' }),
      className,
    )}
  >
    <ArrowSquareOutIcon size={20} weight="bold" aria-hidden />
    {children}
  </a>
);
