// Pre-bundle sign-in redirect.
//
// Served from public/ as a plain classic script and referenced first in
// index.html. The image's Content-Security-Policy sends `script-src 'self'`
// with no nonce, which is why this is an external file and not an inline
// block. It is deferred like the application module but listed before it, so
// it runs as soon as the document is parsed and ahead of any application code.
//
// An anonymous visitor landing on the root or the login page is sent to
// /api-auth/default/init/, where the backend resolves DEFAULT_IDP and starts
// the OIDC flow itself. That endpoint is probed first with probe=1, which
// answers 204 when a default provider is configured and writes no session
// state. Only a 204 triggers the navigation, so a 404, a redirect from a
// backend that predates the probe, and a network or CORS failure all leave
// the visitor here for the application to handle exactly as before.
//
// Whether a session already exists is decided here rather than by the
// backend, because the token lives in web storage under the same key the
// application's own isAuthenticated() reads - and the same key in OIDC
// access-token mode. A token whose recorded expiry has passed counts as no
// session, so a visitor returning after one lapsed takes the fast path rather
// than loading the whole app to be met with a 401.
//
// Everything else (deep links, invitations, an existing session) falls
// through to the application, whose LandingPage keeps the same redirect as a
// fallback.
//
// The decision is published as window.waldurBootRedirect, a promise that
// resolves to true once the navigation has been started. The application
// waits for it before rendering: Firefox cancels a page's in-flight requests
// as soon as a navigation begins, so an application booting alongside the
// redirect sees its lazy chunks fail, and its reload-on-preload-error handler
// would then cancel the redirect and start the race again.
(function (win) {
  'use strict';

  function stored(storageName, key) {
    try {
      var storage = win[storageName];
      return storage ? storage.getItem(key) : null;
    } catch {
      // Blocked cookies and partitioned iframes throw on the accessor itself.
      return null;
    }
  }

  // A micro-app sends its visitors to /login/?next=<its page>. The
  // application keeps that for the tab (RETURN_URL_KEY in
  // src/auth/authNavigation.ts) and goes back to it after sign-in; leaving for
  // the identity provider from here, before the application has run, would
  // lose it. Copied as it is: the application checks it when it reads it.
  function keepReturnUrl(next) {
    if (!next) {
      return;
    }
    try {
      win.sessionStorage.setItem('waldur/auth/next', next);
    } catch {
      // No storage: the visitor lands on the portal instead.
    }
  }

  // A token on its own is not a session: it may have expired while the tab was
  // closed. The application records the expiry it was told by /users/me/, and
  // an expired one is treated as no session at all, so the visitor takes the
  // fast path instead of loading the whole app to be met with a 401.
  //
  // No recorded expiry means the value could not be trusted (impersonation,
  // OIDC access-token mode) or was never written, so any token counts as live.
  //
  // A session is only given up on once it is clearly past its expiry, because
  // the two mistakes are not equal. Believing a dead token costs one slow
  // load, which is what happens today; believing a live one dead sends a
  // signed-in visitor to the identity provider for no reason. So a clock up to
  // a minute fast, and the backend's habit of sliding the expiry forward as
  // the user browses, both fall on the harmless side.
  function sessionLooksLive(storageName) {
    if (!stored(storageName, 'waldur/auth/token')) {
      return false;
    }
    var expiresAt = Date.parse(
      stored(storageName, 'waldur/auth/token_expires_at') || '',
    );
    return isNaN(expiresAt) || Date.now() < expiresAt + 60000;
  }

  function attribute(selector, name) {
    var element = win.document.querySelector(selector);
    return element ? element.getAttribute(name) || '' : '';
  }

  // The app's base path is the directory this script is served from: Vite
  // writes its URL under the build's base (/boot-redirect.js, or
  // /portal/boot-redirect.js for a sub-path build). index.html has no <base>
  // element to read it from, because the Content-Security-Policy's
  // base-uri 'none' refuses one.
  var location = win.location;
  var script = win.document.currentScript;
  var base = new URL('.', (script && script.src) || location.origin + '/')
    .pathname;
  if (location.pathname.indexOf(base) !== 0) {
    return;
  }
  var route = location.pathname.slice(base.length).replace(/\/+$/, '');
  if (route !== '' && route !== 'login') {
    return;
  }

  var params = new URLSearchParams(location.search);
  if (params.has('disableAutoLogin') || params.has('_invitation')) {
    return;
  }

  if (sessionLooksLive('localStorage') || sessionLooksLive('sessionStorage')) {
    return;
  }

  var api = attribute('meta[name="api-url"]', 'content');
  if (!api || api === '__API_URL__' || api.indexOf('%') === 0) {
    return;
  }
  if (api.charAt(api.length - 1) !== '/') {
    api += '/';
  }
  if (typeof win.fetch !== 'function') {
    return;
  }

  var target =
    api +
    'api-auth/default/init/?return_url=' +
    encodeURIComponent(location.origin);
  var lang = stored('localStorage', 'waldur/i18n/lang');
  if (lang) {
    target += '&ui_locales=' + encodeURIComponent(lang);
  }

  win.waldurBootRedirect = win
    .fetch(target + '&probe=1', {
      // A backend that predates the probe answers the OIDC redirect instead
      // of 204; manual keeps the browser from following it here, and the
      // check below ignores it.
      redirect: 'manual',
      credentials: 'omit',
      cache: 'no-store',
    })
    .then(function (response) {
      if (response.status !== 204) {
        return false;
      }
      keepReturnUrl(params.get('next'));
      location.replace(target);
      return true;
    })
    .catch(function () {
      return false;
    });
})(window);
