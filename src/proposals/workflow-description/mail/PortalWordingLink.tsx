import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { useSelector } from 'react-redux';

import { Link } from '@/core/Link';
import { translate } from '@/i18n';
import { isStaff } from '@/workspace/selectors';

/** The way to the portal's own wording, which staff alone may change. In a
 * new tab: the wording being written here may not be saved. */
export const PortalWordingLink = () =>
  useSelector(isStaff) ? (
    <Link
      state="support-notification-messages"
      target="_blank"
      // Small: a step's wording has four buttons beside it on the one row.
      className="me-1.5 inline-flex items-center gap-1.5"
    >
      <ArrowSquareOutIcon size={20} weight="bold" aria-hidden="true" />
      {translate("Edit the portal's wording")}
    </Link>
  ) : null;
