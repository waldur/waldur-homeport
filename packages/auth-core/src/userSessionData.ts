/**
 * Keys in the tab's sessionStorage under this prefix hold what the
 * signed-in user typed and has not saved yet, such as a form's draft: one
 * key per user, the user's uuid in it. Signing out on purpose forgets them
 * all, and signing in forgets anyone else's; a session that merely ends
 * (it expired, another tab ended it) keeps them for the user's return.
 */
export const USER_SESSION_PREFIX = 'waldur/user-session/';

/** Forgets the users' own data kept in the tab, but what `keep` keeps. */
export const forgetUserSessionData = (
  keep: (key: string) => boolean = () => false,
) => {
  try {
    const storage = globalThis.sessionStorage;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(USER_SESSION_PREFIX) && !keep(key)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  } catch {
    // Storage disabled by the browser: nothing was kept.
  }
};

/** Forgets the data kept in the tab of anyone but this user. */
export const forgetOtherUsersSessionData = (userUuid: string) =>
  forgetUserSessionData((key) => key.includes(userUuid));
