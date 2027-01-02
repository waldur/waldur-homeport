import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { forgetOtherUsersSessionData } from 'waldur-auth-core';
// waldur-js-client is deliberately absent from this package's package.json —
// see the comment on the same import in
// packages/api-client/src/requestHelpers.ts.
import { usersMeRetrieve } from 'waldur-js-client';

export interface CurrentUser {
  uuid: string;
  fullName: string;
  firstName: string;
  email: string;
  isStaff: boolean;
  isSupport: boolean;
  imageSrc?: string;
  token?: string;
  ipAddress: string;
  /** The user has accepted the terms of service. */
  termsAccepted: boolean;
  /** The profile fields the operator requires and the user has not filled. */
  missingProfileFields: string[];
  /** What locks profile fields: see isProfileFieldLocked in waldur-form. */
  identityProviderFields: string[];
  registrationMethod: string;
  /** The identity provider's name, when it has one. */
  identityProviderLabel: string;
  /** The names of the user's active roles, for the quick shortcuts menu's
   * visibility rules (see microApps.ts). */
  roleNames: string[];
  /** The kinds of expert position the user holds on calls, for the same
   * rules. */
  positions: string[];
  /** The user's values of the user-scoped feature flags. */
  features?: Record<string, Record<string, boolean>>;
  /** The operator's micro-app settings for the user (see microApps.ts). */
  microApps?: Record<string, boolean>;
  /** The operator's values for the settings of the apps the user may open,
   * by app (see microAppConfig.ts). */
  microAppConfig?: Record<string, Record<string, unknown>>;
  /** The apps the user may open that collect feedback. */
  microAppFeedback?: string[];
}

/** The names of the roles a user holds now: active, not expired. */
export const activeRoleNames = (
  permissions?: Array<{
    role_name: string;
    is_active?: boolean | null;
    expiration_time?: string | null;
  }>,
): string[] => {
  const now = Date.now();
  return [
    ...new Set(
      (permissions ?? [])
        .filter(
          (permission) =>
            permission.is_active !== false &&
            (!permission.expiration_time ||
              new Date(permission.expiration_time).getTime() > now),
        )
        .map((permission) => permission.role_name),
    ),
  ];
};

type UsersMeData = NonNullable<
  Awaited<ReturnType<typeof usersMeRetrieve>>['data']
>;

/** The /users/me/ answer as the shell uses it. */
export const toCurrentUser = (data: UsersMeData): CurrentUser => ({
  uuid: data.uuid,
  fullName: data.full_name,
  firstName: data.first_name,
  email: data.email,
  isStaff: Boolean(data.is_staff),
  isSupport: Boolean(data.is_support),
  imageSrc: data.image ?? undefined,
  token: data.token ?? undefined,
  ipAddress: data.ip_address,
  termsAccepted: Boolean(data.agreement_date),
  missingProfileFields: data.profile_completeness?.missing_fields ?? [],
  identityProviderFields: data.identity_provider_fields ?? [],
  registrationMethod: data.registration_method ?? '',
  identityProviderLabel: data.identity_provider_label ?? '',
  roleNames: activeRoleNames(data.permissions),
  positions: data.call_positions ?? [],
  features: data.features,
  microApps: data.micro_apps,
  microAppConfig: data.micro_app_config,
  microAppFeedback: data.micro_app_feedback,
});

const CurrentUserContext = createContext<CurrentUser | null | undefined>(
  undefined,
);
const CurrentUserSettledContext = createContext(false);
const ReloadCurrentUserContext = createContext<() => Promise<void>>(() =>
  Promise.resolve(),
);

/**
 * Constructed once, inside AppShell, rather than by each app. By the time
 * AppShell mounts, bootstrapMicroApp() has already run configureAuthCore()/
 * initApiClient() (see bootstrap.ts), so this authenticated /users/me/ call
 * needs no app-specific wiring — the same /users/me/ endpoint and fields
 * src/navigation/header/UserDropdown.tsx's real dropdown reads (full_name/
 * email/image/first_name/is_staff/token/ip_address). Stays null (falls back
 * to UserMenu's own placeholder) on any failure — no backend/not
 * authenticated is a normal dev-time state here, not an error worth
 * surfacing over a decorative header element.
 */
export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [settled, setSettled] = useState(false);
  const mounted = useRef(false);

  const load = useCallback(async () => {
    const { data } = await usersMeRetrieve();
    if (!mounted.current || !data) return;
    // What someone signed in before typed in this tab, and left without
    // signing out here.
    forgetOtherUsersSessionData(data.uuid);
    setUser(toCurrentUser(data));
  }, []);

  useEffect(() => {
    mounted.current = true;
    load()
      .catch(() => {})
      .finally(() => {
        if (mounted.current) setSettled(true);
      });
    return () => {
      mounted.current = false;
    };
  }, [load]);

  return (
    <CurrentUserSettledContext.Provider value={settled}>
      <ReloadCurrentUserContext.Provider value={load}>
        <CurrentUserContext.Provider value={user}>
          {children}
        </CurrentUserContext.Provider>
      </ReloadCurrentUserContext.Provider>
    </CurrentUserSettledContext.Provider>
  );
}

/**
 * Whether /users/me/ has answered, either way. The current user is null both
 * while it loads and after it failed; this tells the two apart.
 */
export function useCurrentUserSettled(): boolean {
  return useContext(CurrentUserSettledContext);
}

/** Reads /users/me/ again, after a change to the user's own account. */
export const useReloadCurrentUser = () => useContext(ReloadCurrentUserContext);

/** Must be called from inside <AppShell> — its Provider is what fetches the value. */
export function useCurrentUser(): CurrentUser | null {
  const value = useContext(CurrentUserContext);
  if (value === undefined) {
    throw new Error('useCurrentUser() must be used inside <AppShell>.');
  }
  return value;
}
