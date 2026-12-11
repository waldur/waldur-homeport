import { ReactNode } from 'react';

import { CopyToClipboardButton } from '@/core/CopyToClipboardButton';
import { translate } from '@/i18n';

interface EntityHeaderProps {
  title: string;
  slug: string;
  /** Defaults to "ID". The slug is what a user quotes to support, so it is
   *  relabelled rather than hidden where the object has another name. */
  idLabel?: string;
  badge: ReactNode;
  helpText?: string;
  className?: string;
  /** Utilities that do not change the entity. Decisions go in the sidebar. */
  actions?: ReactNode;
}

export const EntityHeader = ({
  title,
  slug,
  badge,
  helpText,
  className,
  idLabel,
  actions,
}: EntityHeaderProps) => (
  <div className={className}>
    <div className="flex max-md:flex-col md:items-center max-md:gap-3 mb-1">
      {/* Inline, so the badge follows the last word of a wrapped title. */}
      <div className="text-2xl">
        <h1 className="mb-0 me-3 inline text-2xl">{title}</h1>
        <span className="inline-flex align-middle">{badge}</span>
      </div>
      {actions && <div className="md:ms-auto">{actions}</div>}
    </div>
    <p className="text-sm text-quaternary mb-1">
      {idLabel ?? translate('ID')}: {slug}{' '}
      <CopyToClipboardButton
        value={slug}
        onlyButton
        size={20}
        buttonClassName="ms-1.5"
      />
    </p>
    {helpText && <p className="text-sm text-quaternary mb-0">{helpText}</p>}
  </div>
);
