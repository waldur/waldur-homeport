import { translate } from 'waldur-i18n-runtime';
import { ExternalTextLink } from 'waldur-ui';

import { PORTAL_WORDING_URL } from '../links';
import { useIsStaff } from '../queries';

/** The way to the portal's own wording, which staff alone may change. In a
 * new tab: the wording being written here may not be saved. */
export const PortalWordingLink = () =>
  useIsStaff() ? (
    <ExternalTextLink
      href={PORTAL_WORDING_URL}
      // Small: a step's wording has four buttons beside it on the one row.
      className="me-1.5 px-0 text-sm"
    >
      {translate("Edit the portal's wording")}
    </ExternalTextLink>
  ) : null;
