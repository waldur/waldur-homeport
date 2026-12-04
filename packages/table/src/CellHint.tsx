import { InfoIcon } from '@phosphor-icons/react';
import { ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { HelpIcon } from 'waldur-ui';

/**
 * Something only some rows have, and nobody needs to scan for (why a request
 * was declined), behind an info icon beside the value: the portal's
 * HelpIcon, which opens on hover, keyboard focus and tap. What people do
 * scan for gets a column of its own instead.
 */
export const CellHint = ({
  hint,
  children,
}: {
  hint?: string | null;
  children: ReactNode;
}) =>
  hint ? (
    // The text truncates in a narrow column; the icon stays in view.
    <span className="flex min-w-0 items-center gap-1">
      <span className="min-w-0 truncate">{children}</span>
      <HelpIcon
        label={hint}
        icon={InfoIcon}
        aria-label={translate('Details')}
      />
    </span>
  ) : (
    <>{children}</>
  );
