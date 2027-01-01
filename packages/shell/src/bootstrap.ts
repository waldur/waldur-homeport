import {
  clearAuthTokens,
  configureAuthCore,
  initApiClient,
  StorageAdapter,
} from 'waldur-auth-core';
import { saveSplashBranding } from 'waldur-boot-splash';
import {
  applySidebarStyle,
  DEFAULT_PRIMARY_COLORS,
  getInitialTheme,
  initBrandTokens,
  initFontFamily,
  resolveSidebarStyle,
  SidebarStyle,
} from 'waldur-design-tokens';
import {
  LanguageUtilsConfig,
  LanguageUtilsService,
  loadSharedLocale,
  parseLanguageCodes,
  translate,
} from 'waldur-i18n-runtime';
import { setErrorResponseFormatter } from 'waldur-notifications';
import {
  fetchRuntimeConfig,
  getApiUrlFromMeta,
  RuntimeConfigData,
} from 'waldur-runtime-config';
import { initSentry, SentryInitOptions } from 'waldur-telemetry';

import { formatApiError } from './formatApiError';
import { requestReauthentication } from './reauthentication/prompt';
import { createSharedStorage } from './sharedStorage';
import {
  isConfiguredSidebarStyle,
  setConfiguredSidebarStyle,
} from './sidebarStyleConfig';

// The default green ramp's brand step, which is the backend's own real default
// (src/SettingsDescription.ts's BRAND_COLOR setting) — not an arbitrary
// placeholder. A micro-app that never overrides defaultBrandColor renders with
// the same default a fresh, unconfigured Waldur deployment would.
const DEFAULT_BRAND_COLOR = DEFAULT_PRIMARY_COLORS[600];

export interface MicroAppBootstrapConfig {
  /** Defaults to getApiUrlFromMeta() (the page's own `<meta name="api-url">`)
   * — every micro-app reads this the same way, so there's rarely a reason
   * to override it. */
  apiUrl?: string;
  /** Defaults to a plain redirect to this origin's '/', which keeps neither
   * the page nor ASSET_PATH. mountMicroApp, which every app starts with,
   * passes portalLoginRedirect instead: the portal's sign-in page, and back
   * to the same page afterwards. */
  onSessionExpired?: () => void;
  /** For an app with no page an anonymous visitor may see: with no stored
   * session it hands off to onSessionExpired at once, instead of loading
   * and failing every request. Without it, a 401 leads to sign-in only
   * once the tab has had a session (auth-core's handleUnauthorizedResponse),
   * so a visitor who arrives signed out just sees the requests fail. */
  requireSession?: boolean;
  /** Whether requests may carry the session yet: once the backend's plugin
   * config has loaded, so that isOidcAccessTokenEnabled is known. Defaults to
   * whether bootstrapMicroApp's own config request has answered, failed
   * or hung. A 401 before then is ignored: the request went out without the
   * session.
   * An app that passes this should pass isOidcAccessTokenEnabled too; without
   * it, a session other than a DRF token's is never dropped on a 401. */
  isConfigLoaded?: () => boolean;
  /** Defaults to the backend's OIDC_ACCESS_TOKEN_ENABLED, read from the
   * config bootstrapMicroApp fetches. */
  isOidcAccessTokenEnabled?: () => boolean;
  defaultFontFamily?: string;
  /** Plain SidebarStyle, not ConfiguredSidebarStyle — 'auto' ("match
   * theme") can't be resolved yet this early, before any theme is known;
   * it's correctly re-resolved once the backend's real SIDEBAR_STYLE
   * setting (which can be 'auto') loads. */
  defaultSidebarStyle?: SidebarStyle;
  /** Defaults to the backend's own real BRAND_COLOR default — see
   * DEFAULT_BRAND_COLOR's own comment. Re-applied automatically once the
   * tenant's real BRAND_COLOR loads, same as FONT_FAMILY/SIDEBAR_STYLE
   * below, so this is only ever the placeholder shown before that. */
  defaultBrandColor?: string;
  /** Defaults to waldur-i18n-runtime's loadSharedLocale() — the repo root's
   * shared locales/*.json catalogs, the same ones waldur-homeport's own
   * src/i18n loads. Override only for a micro-app with its own separate
   * translation catalogs. */
  loadLocale?: LanguageUtilsConfig['loadLocale'];
  /** Omit to skip Sentry entirely — not every micro-app has a DSN yet. An
   * empty dsn also disables Sentry (its own SDK's behavior), so there's no
   * need to pass this at all until a real DSN exists. */
  sentry?: SentryInitOptions;
}

let redirectingToSignIn = false;

// The backend's plugin settings, once fetchRuntimeConfig() has answered: what
// tells an OIDC session's header (Bearer) from a DRF token's (Token).
let loadedPlugins: Record<string, any> | undefined;
// Whether that request has answered, or failed. Until then no request carries
// the session, as in the portal: the config request itself goes out without
// it (a dead token would get it a 401), and the header's form is not known.
let runtimeConfigSettled = false;
// How long the app waits for that answer. A request that hangs would otherwise
// keep it on the boot splash for good; after this it starts as it does when
// the request fails, and an answer that still comes is applied then.
const CONFIG_WAIT_MS = 10_000;
// Whether that wait ran out, so requests went out with a header whose form was
// a guess. An answer that comes later cannot tell which 401s those caused.
let headerWasGuessed = false;
let configSettled: Promise<unknown> = Promise.resolve();

// Methods whose token is a DRF token, sent as `Token` whatever the deployment's
// OIDC setting (auth-core's authHeader.ts).
const DRF_TOKEN_METHODS = ['local', 'passkey'];

/**
 * Bootstraps a micro-app's shared shell state in one call — auth/API
 * client config, font/brand/sidebar-style tokens, i18n, Sentry. Call once,
 * at module scope (not inside a component or effect): the synchronous
 * portion below runs to completion before this function returns, setting
 * CSS custom properties tailwind.css and the design-tokens files read from first
 * paint (an app that only set them later, after mount, would flash
 * unstyled in between — mirrors waldur-homeport's own afterBootstrap.tsx
 * sequencing). The rest — fetching runtime config, refining those same
 * tokens with the tenant's real values, initializing i18n/Sentry — is
 * genuinely async (a real network request) and is kicked off before this
 * function returns without being awaited; nothing in it needs to complete
 * before first paint, so there's no need to stage it inside a component's
 * effect just to get "runs after the sync part" — module scope already
 * guarantees that ordering. The returned promise lets a caller that needs
 * the fetched config for its own app-specific plugin settings await it;
 * every value in MicroAppBootstrapConfig is optional, so a micro-app with
 * no special requirements can call this with no arguments at all.
 */
export function bootstrapMicroApp(
  config: MicroAppBootstrapConfig = {},
): Promise<RuntimeConfigData | undefined> {
  const languageStorage = createSharedStorage('i18n/lang');
  loadedPlugins = undefined;
  runtimeConfigSettled = false;
  headerWasGuessed = false;

  // Readable API errors in toasts (showErrorResponse, useManagedMutation),
  // as the portal's own formatter gives it; an app may register its own.
  setErrorResponseFormatter(formatApiError);

  const tokenStorage = createSharedStorage('auth/token');
  const methodStorage = createSharedStorage('auth/method');
  const impersonationStorage = createSharedStorage('auth/impersonation');
  const leave =
    config.onSessionExpired ??
    (() => {
      window.location.href = '/';
    });
  const sendsSession = config.isConfigLoaded ?? (() => runtimeConfigSettled);
  const isOidcAccessTokenEnabled =
    config.isOidcAccessTokenEnabled ??
    (() => Boolean(loadedPlugins?.WALDUR_CORE?.OIDC_ACCESS_TOKEN_ENABLED));
  // Whether the header the session went out with is the one it needs. A DRF
  // token is always `Token`; any other session's form comes from the
  // backend's OIDC_ACCESS_TOKEN_ENABLED, which a failed config request never
  // told us, and a late one only after requests had gone out.
  const headerIsRight = () =>
    DRF_TOKEN_METHODS.includes(methodStorage.get()) ||
    config.isOidcAccessTokenEnabled !== undefined ||
    (loadedPlugins !== undefined && !headerWasGuessed);
  const dropSession = () => {
    clearAuthTokens();
    impersonationStorage.remove();
    createSharedStorage('auth/token_expires_at').remove();
  };
  // The stored session is dead: drop it, as the portal does on a 401, before
  // leaving. Left behind, it would make the portal's sign-in page take the
  // visitor for signed in and send them on to its front page, forgetting the
  // page they are to come back to. A 401 to a request sent without the
  // session says nothing about it, and one that may come from a wrong header
  // leaves the session alone: dropping it would sign every portal tab out.
  const onSessionExpired = () => {
    if (!sendsSession()) {
      return;
    }
    if (headerIsRight()) {
      dropSession();
    }
    leave();
  };

  configureAuthCore({
    storage: {
      token: tokenStorage,
      method: methodStorage,
      impersonation: impersonationStorage,
      language: languageStorage,
    },
    getApiEndpoint: () => config.apiUrl ?? getApiUrlFromMeta(),
    isConfigLoaded: sendsSession,
    isOidcAccessTokenEnabled,
    onSessionExpired,
    // A request the API refuses until the user confirms it is them (revealing
    // an API key, say) asks in "Confirm it's you", which AppShell renders,
    // and is sent again with the grant. Without it the 401 reached the app.
    onReauthenticationRequired: requestReauthentication,
  });

  redirectingToSignIn = Boolean(config.requireSession && !tokenStorage.get());
  if (redirectingToSignIn) {
    dropSession();
    leave();
  }

  initApiClient();
  initFontFamily(config.defaultFontFamily ?? 'Inter');
  applySidebarStyle(config.defaultSidebarStyle ?? 'dark');
  initBrandTokens(config.defaultBrandColor ?? DEFAULT_BRAND_COLOR);

  const request = fetchRuntimeConfig().then((runtimeConfig) => {
    loadedPlugins = runtimeConfig.plugins ?? {};
    return runtimeConfig;
  });
  configSettled = new Promise<void>((resolve) => {
    const settle = () => {
      clearTimeout(timer);
      runtimeConfigSettled = true;
      resolve();
    };
    const timer = setTimeout(() => {
      headerWasGuessed = true;
      settle();
    }, CONFIG_WAIT_MS);
    request.then(settle, settle);
  });
  const finished = finishBootstrapAsync(languageStorage, config, request);
  bootstrapped = finished;
  return finished;
}

/**
 * Whether bootstrapMicroApp() has just sent a visitor with no session to sign
 * in (requireSession). The page is on its way out: an app that rendered now
 * would mount for nothing and send requests that can only fail.
 */
export const isRedirectingToSignIn = () => redirectingToSignIn;

/**
 * Settles once bootstrapMicroApp()'s config request has answered, failed or
 * taken longer than CONFIG_WAIT_MS, and requests carry the session from then
 * on. Never rejects. An app renders after it (mountMicroApp waits), so none of
 * its requests goes out without the session, or while the answer that tells
 * the header's form may be about to come.
 */
export const whenSessionHeaderKnown = () => configSettled;

// Resolved from the start, for an app that never calls bootstrapMicroApp().
let bootstrapped: Promise<unknown> = Promise.resolve();

/**
 * Settles once bootstrapMicroApp() has finished: the tenant's brand, font,
 * sidebar style and language are applied, or it gave up on them. Never
 * rejects. AppShell keeps the boot splash up until then, so the switch from
 * the defaults to the tenant's look happens behind it.
 */
export const whenMicroAppBootstrapped = () => bootstrapped;

/**
 * Silently keeps whatever the sync half above already set as defaults on
 * any failure (no backend, not authenticated) — same fallback
 * waldur-homeport's own afterBootstrap.tsx uses.
 */
async function finishBootstrapAsync(
  languageStorage: StorageAdapter,
  config: MicroAppBootstrapConfig,
  request: Promise<RuntimeConfigData>,
): Promise<RuntimeConfigData | undefined> {
  let runtimeConfig: RuntimeConfigData | undefined;
  try {
    runtimeConfig = await request;

    const fontFamily = runtimeConfig.plugins?.WALDUR_CORE?.FONT_FAMILY;
    if (fontFamily) {
      initFontFamily(fontFamily);
    }

    const brandColor = runtimeConfig.plugins?.WALDUR_CORE?.BRAND_COLOR;
    if (brandColor) {
      initBrandTokens(brandColor);
    }

    const sidebarStyle = runtimeConfig.plugins?.WALDUR_CORE?.SIDEBAR_STYLE;
    if (sidebarStyle && isConfiguredSidebarStyle(sidebarStyle)) {
      setConfiguredSidebarStyle(sidebarStyle);
      applySidebarStyle(resolveSidebarStyle(sidebarStyle, getInitialTheme()));
    }

    LanguageUtilsService.init({
      languageChoices: runtimeConfig.languageChoices,
      defaultLanguage: runtimeConfig.defaultLanguage,
      loadLocale: config.loadLocale ?? loadSharedLocale,
      storage: languageStorage,
      // The operator's language menu, as the portal shows it.
      enabledLanguages: parseLanguageCodes(
        runtimeConfig.plugins?.WALDUR_CORE?.LANGUAGE_CHOICES,
      ),
    });
    LanguageUtilsService.checkLanguage();

    // Fire and forget: only the next visit's splash, in this app or any
    // other Waldur app on the origin, depends on it. Once the user's
    // language has loaded, so the splash text is cached in it.
    const core = runtimeConfig.plugins?.WALDUR_CORE;
    if (core) {
      void LanguageUtilsService.whenLoaded().then(() =>
        saveSplashBranding(core, { translate }),
      );
    }

    // Bootstrapped means in the user's language too, so the first page
    // doesn't flip from English once the dictionary arrives.
    await LanguageUtilsService.whenLoaded();
  } catch {
    // no backend / not authenticated — same silent fallback afterBootstrap.tsx uses
  }

  if (config.sentry) {
    initSentry(config.sentry);
  }

  return runtimeConfig;
}
