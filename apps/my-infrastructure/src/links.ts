import { createPortalLinks } from 'waldur-shell';

/** The portal's pages, for what this app leaves to it. */
export const portal = createPortalLinks('my-infrastructure');

/** The user's SSH keys, managed in the portal's profile. */
export const portalSshKeysUrl = () => portal.page('/profile/keys/');
