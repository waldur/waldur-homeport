# Micro-Apps Guide

How standalone apps under `apps/*` (e.g. `apps/micro-app-poc`) are built,
served, and deployed alongside the root Waldur Homeport app. This is the
systematic explanation the Dockerfile, `docker/nginx-tpl.conf`,
`docker/entrypoint.sh`, and `.gitlab-ci.yml` comments point back to — read
this instead of reconstructing the mechanism from those comments.

## What a micro-app is

Any directory under `apps/*` is a standalone Vite app, its own yarn
workspace member (root `package.json`'s `"workspaces"` already includes
`"apps/*"`), consuming `packages/*` the way a genuinely separate
micro-frontend would — not through the root app's own `src/`, its
`vite.config.ts` aliases, or its Tailwind theme overrides. See
`apps/micro-app-poc` for a concrete example and what building one that
way surfaced about `packages/*`'s own portability gaps.

A new micro-app that wants the same Sidebar/TopBar chrome, page-content
error boundary, and app bootstrap sequence (auth, font/brand-token,
sidebar-style, i18n, Sentry) doesn't need to rebuild any of that — see
`packages/shell` (`waldur-shell`) and `apps/micro-app-poc/README.md`'s
"Shared app-shell" section. Reach for it directly rather than re-deriving
the same wiring per app.

The same goes for breadcrumbs: use `waldur-ui`'s `BreadcrumbTrail` (with
`BreadcrumbsProvider` and `useBreadcrumbs` once pages set their own crumbs)
rather than copying `src/navigation/header/breadcrumb/`. It knows no router:
a `LinkProvider` around the app turns a crumb's `to` (and a `StatCard`'s
`link`) into your router's link. See [breadcrumbs.md](breadcrumbs.md).

The boot splash is shared too: see [Boot splash](#boot-splash).

Pages and routing are shared as well; don't copy them from another app:

- **`waldur-layout`** (`packages/layout`) holds page-level layouts built on
  `waldur-ui`. It knows no router, so the main app can use it too:
  - `Page` is the page column, the same width on every page.
  - `PageHeader` takes breadcrumbs or a `context` line, plus `title`,
    `badge`, `description` and `actions`. A page about one object (a
    resource, a project) uses the portal's hero card, not `PageHeader`.
  - `PageSection` and `SectionCard` are a titled section and a titled card.
  - `QueryState` covers loading, "could not load" with Reload, and empty.
  - `ScopeSectionsNav` is the sidebar tree for an app scoped to projects:
    every project, the active one open on the app's sections.

  An app that uses it adds `@source '../../../packages/layout/src';` to
  its `tailwind.css`.

- **`waldur-shell`** holds the plumbing:
  - `mountMicroApp({ appName, App, queryKey })`, from `waldur-shell/mount`,
    starts an app from its `main.tsx`: it runs `bootstrapMicroApp()`, sends an expired session to
    the portal's sign-in page and back, and renders `App` inside a query
    client and the Redux store `waldur-table` needs. After a successful
    mutation it refetches the queries under `queryKey` and the tables'
    pages. Any `bootstrapMicroApp()` option (`requireSession`,
    `onSessionExpired`, …) can be passed along.
  - `createAppRouter({ appName, parse })` is the History API router. It
    gives `useRoute`, `navigate`, `replace`, and `renderLink` for
    `LinkProvider`, and `href(path, query)` for the URL of one of the
    app's pages: its base, the path, and a query string of the values
    that are set. `block(leave)` asks `leave` before `navigate` or an
    in-app link leaves the page (a form with answers not saved): false,
    or a blocker that throws or rejects, stays. A move within the page
    (query, hash) and `replace` are not asked, and a second move while
    one is asked about is dropped, as is the one asked about when the
    browser goes back or forward meanwhile. Blockers guard in-app
    navigation only: the browser's back and forward and a reload are not
    intercepted, so a page that must not lose input keeps a local draft
    of it (as the expert workspace's report forms do, in `sessionStorage`
    under waldur-auth-core's `USER_SESSION_PREFIX`: signing out on
    purpose forgets it, signing in forgets other users', an expired
    session keeps it). Pair it with a `beforeunload` listener for closing
    the tab and portal links.
  - `createPortalLinks(appName)` links back into the portal, both under it
    and on a standalone dev server: `page(path)`, `resource(uuid)` (a
    resource's details page), `logout()` for `AppShell`'s `logoutHref`, and
    `login(next)`. An app keeps one in its `links.ts`
    (`export const portal = createPortalLinks('<app>')`). It builds on
    `portalUrl(appName, path)`.
  - `useFormatMoney()` formats amounts in the deployment's currency.

`apps/ai-inference` is the reference for a project-scoped app, and
`apps/provider-calls` for a flat one.

**The convention is directory presence, not a manifest.** Every `apps/*`
member is picked up automatically — by `yarn install` (via the
workspace glob), by the Dockerfile's build loop, by CI's typecheck/build
job, and by the generated nginx routing. A new micro-app needs zero
Dockerfile/nginx/`entrypoint.sh`/CI changes — see
[Adding a new micro-app](#adding-a-new-micro-app).

## Local development

```bash
yarn workspace <package-name> dev   # dev server, own port (see its vite.config.ts)
yarn apps:typecheck                 # tsc --noEmit for every apps/* member
yarn apps:build                     # vite build for every apps/* member
```

`apps:typecheck`/`apps:build` (root `package.json`) run via
`yarn workspaces foreach -A --include 'apps/*' run <script>` — one generic
command instead of a hand-maintained script pair per app.

### Testing the subpath locally, with HMR

The micro-app dev servers listen on `MICRO_APPS_PORT_BASE` plus a fixed
offset per app (5180–5183 by default), and the root app's proxy reads the
same variable. A second checkout on the machine sets its own base, e.g.
`MICRO_APPS_PORT_BASE=11156`, for both its root dev server and its apps.

The root app's own `vite.config.ts` can proxy a micro-app's subpath to its
dev server, mirroring the production nginx routing below without a full
Docker build — see `apps/micro-app-poc/README.md` for the exact commands.
This needs the micro-app's own `vite.config.ts` to set its `base` to match
(env-var-gated, so standalone dev stays at `/`) — otherwise Vite's own dev
paths (`/@vite/client`, `/@fs/*`) collide between the two dev servers
sharing one origin. Currently hardcoded to `micro-app-poc`'s one proxy
entry/port; generalizing to every `apps/*` member automatically would need
a small discoverable ports registry (e.g. a `devPort` field in the
`waldur` block of the app's package.json) — not worth it with
only one real example today.

## Boot splash

`packages/boot-splash` (`waldur-boot-splash`) gives every app the same
branded loading screen as the root app, from the very first frame:

- **`waldurBootSplash()`** (`waldur-boot-splash/vite`) goes in the app's
  `vite.config.ts`. It inlines the splash's styles into the app's own
  `index.html`, adds its markup at the end of `<body>` (outside the app's
  root, as a fixed layer), and links a small `boot-splash.js` that runs
  render-blocking in `<head>` and brands the splash from the cache before it
  paints. The script is served in dev and emitted in build as a
  content-hashed file under `assets/`, so nginx's immutable caching applies
  and a new version always gets a new URL. It is an external file, not
  inline, because production sends `script-src 'self'`. `index.html` itself
  needs nothing. Other pages built with the same config, such as Storybook's
  `iframe.html`, are left alone.
- **`saveSplashBranding(WALDUR_CORE, { translate })`** caches the
  deployment's name, brand colour, compact logo and dark-theme setting, and
  the splash's text in the user's language, for the next visit. The logo is
  redrawn at display size into a small data URI; one that can't be made
  small enough is dropped, so the splash shows the default mark instead of an
  empty box. `bootstrapMicroApp()` calls it once the runtime config and the
  user's language have loaded; the root app calls it from
  `afterBootstrap()`.
- **`useBootSplashDismiss(ready)`** (`waldur-boot-splash/react`) fades the
  splash out once `ready`, or removes it if unmounted first, so a crash
  never stays hidden behind it. `AppShell` passes "bootstrapped"
  (`whenMicroAppBootstrapped()` from `waldur-shell`): the splash stays
  until the tenant's brand, font, sidebar style and language are applied,
  so the switch from the defaults happens behind it. The root app instead
  waits for its first route and that route's code chunks
  (`src/BootSplashGate.tsx`). For anything else, `dismissBootSplash()`.

Every app on the origin shares the cache (`waldur/boot-splash`) and the
theme key, so the root app and its micro-apps brand each other's splash: a
user who has opened one gets a branded splash in the others on first visit.
A browser that has never loaded any of them starts with a neutral splash (no
logo, name or brand colour) and takes the deployment's branding, with English
text, once the configuration answers. If the app is ready first, the splash
goes away unbranded.

A micro-app that crashes before `AppShell` mounts keeps the splash, whose
"Taking longer than usual" notice offers a reload after 8 seconds. Mount
`useBootSplashDismiss` higher up, or call `dismissBootSplash()` from the
error screen, if the app has one of its own.

## Authentication gate

A micro-app shares the portal's session: it reads the same `waldur/auth/token`
key (`createSharedStorage`). Signing in always happens on the portal's own
sign-in page, and the user comes back to the exact micro-app page they were on,
including its query and hash.

**Turn it on with `requireSession: true`** in `mountMicroApp()`, for an app
with no page an anonymous visitor may see:

```ts
mountMicroApp({ appName: 'ai-inference', App, requireSession: true });
```

A visitor with no stored token is then sent to sign in before the app renders:
`mountMicroApp` skips rendering (`isRedirectingToSignIn()`), and the boot
splash stays up until the page goes. Leave it off for an app with public pages.
Without it, an anonymous visitor's requests fail with 401s and nothing
redirects: `waldur-auth-core` ignores a 401 when no token is stored.

**An expired session** (a token that `/users/me/` answers with 401) is sent to
sign in either way. The dead token is dropped from shared storage first, as
the portal does on a 401; otherwise the portal's sign-in page would take the
visitor for signed in and send them to its front page.

Requests carry the session only once the app's config request
(`/api/configuration/`) has answered, as in the portal: that request goes out
without it, so a dead token cannot fail it, and its answer says whether the
header is `Token` or `Bearer` (`OIDC_ACCESS_TOKEN_ENABLED`). `mountMicroApp`
renders the app after it (`whenSessionHeaderKnown()`), behind the boot splash.
If the config request fails, or has not answered within 10 seconds, the app
starts anyway: a password or passkey session is still sent as `Token`, and any
other session, whose form is not known, is kept on a 401 rather than dropped,
even if the config arrives later. `mountMicroApp` sets `onSessionExpired` to
`portalLoginRedirect(appName)`; pass your own to override it.
`bootstrapMicroApp()` called alone falls back to `/`, which keeps neither the
page nor `ASSET_PATH`.

**How the user comes back:**

1. The micro-app sends `/login/?next=<its full URL>`
   (`createPortalLinks(appName).login()`), under the portal's base, so
   `ASSET_PATH` is respected.
2. The sign-in page keeps `next` for the tab in sessionStorage
   (`waldur/auth/next`, `rememberReturnUrl` in `src/auth/authNavigation.ts`),
   so it survives a round trip through an OAuth/OIDC or SAML2 identity
   provider. On a deployment with a default identity provider,
   `public/boot-redirect.js` leaves for it before the portal has run, and
   keeps `next` itself.
3. Every sign-in method ends in `redirectOnSuccess()`, which leaves the portal
   for that page with a full page load.
4. If a fresh sign-in first has to enrol a passkey or complete the profile, the
   request waits. The gate page goes back to the micro-app once it is
   satisfied.

A visitor who reaches `/login/?next=` with a session already stored, for
example because they signed in again in another tab, goes straight back once
the backend has confirmed the session. If it refuses, they get the sign-in
form and return after it. They are not sent back to the same page twice within
five minutes without signing in, but to the portal's landing page: a micro-app
that refuses a session the portal accepts would otherwise bounce them forever.

The same `?next=` works for any link to the sign-in page, for example one
written by hand.

**What is accepted.** `safeReturnUrl` takes only a page on this origin under
the portal's base path. It rejects other origins, protocol-relative
(`//host`) and `javascript:` URLs, unparseable values, and the steps of
signing in or out (`login/`, `logout/`, `login_completed/…`,
`oauth_login_completed/…`, `saml2_discovery_completed/`, `passkey-required/`
and the like). Anything else is dropped silently, and sign-in lands where it
would have without it.

**When it is forgotten:** on signing out, when an OAuth sign-in is diverted to
an organization join request, once the user is on a page of the portal, and
whenever the portal records a page of its own to return to (an expired session
on a portal page), or the sign-in page is given a `next` it refuses. The most
recent intent wins, and the next person to sign in in that tab is not sent to
it. A request waiting behind a passkey or profile gate is kept.

**Testing it locally** needs the micro-app and the portal on one origin, as in
production: go through the root app's proxy
([Testing the subpath locally](#testing-the-subpath-locally-with-hmr)). The
micro-app's own dev server is another origin and does not see the portal's
token.

**Known gap.** `createSharedStorage` always reads `localStorage`, while the
portal follows `ENV.authStorage`. A deployment that switched the portal to
`sessionStorage` would leave every micro-app without the token.

## Terms of service and profile gate

Before an app's pages, `AppShell` asks a signed-in user for what the portal
asks for too (`isUserValid` in `src/user/UsersService.ts`):

1. **The terms of service**, while `/users/me/` has no `agreement_date`. They
   are accepted in the app, and its page opens then.
2. **A complete profile**, while `profile_completeness` names a missing field
   the profile page shows (`ENABLED_USER_PROFILE_ATTRIBUTES`). The user fills
   in the missing fields in the app, with the inputs the portal's profile page
   uses (`getProfileField` in `waldur-form`), and the page opens once nothing
   is missing. Three kinds of field have no input there:
   - Locked by the identity provider: the app says that it did not send them.
   - Email: the app links to the portal, which comes back to the app's page
     once nothing is missing. The link is `createPortalLinks(appName).login()`,
     and the sign-in page sends a user with a session through the profile gate
     ([Authentication gate](#authentication-gate)).
   - Shown but not editable on the profile page, such as affiliations: the app
     names them and refers the user to support.

Until then neither the app's pages nor its navigation render. Staff and support
are never held back; staff impersonating a user are not held back by missing
terms, which they may not accept for the user. An app has nothing to do for it,
but a mocked user in its tests needs an `agreement_date`. Like the portal's,
the gate is in the browser only: the API does not enforce the terms.

## Build & serve pipeline

Every `apps/*` member ships inside the **same production image** as the
root app, at its own subpath on the same domain/port — not as a separate
deployment. Three files cooperate, each scanning for `apps/*` content
rather than naming it:

1. **`Dockerfile`** — after the root app's own `vite build`, loops over
   `apps/*/`, builds each with `vite build <app_dir> --base="$ASSET_PATH<name>/"`
   (the same `$ASSET_PATH` build arg the root app's build uses — see
   "ASSET_PATH (relocated deployments)" below), and nests the
   result into `dist/<name>/` alongside the root app's own `dist/`. The
   final image stage is then one single `COPY` of the whole tree — no
   per-app `COPY` lines.
2. **`docker/entrypoint.sh`** — at container start, generates one nginx
   `location` block per `apps/*` directory it finds under the html root,
   into `/etc/nginx/conf.d/micro-apps.conf` (created empty at build time so
   the `include` below is never missing). It also substitutes the real
   `API_URL` into every app's `index.orig.html` (root's and every
   micro-app's — anywhere it finds that filename), the same
   `__API_URL__`-placeholder mechanism the root app uses via
   `VITE_API_URL=__API_URL__` at build time.
3. **`docker/nginx-tpl.conf`** — just `include`s that generated file. No
   micro-app location block is hand-written here.

### `ASSET_PATH` (relocated deployments)

`ASSET_PATH` lets an entire deployment (root app + every micro-app) be
relocated under a URL prefix — used by the k8s MR-preview environment,
which sets it to `/<mr-id>/` so multiple preview deployments can share one
domain. It exists in two forms that must not be confused:

- **Build-time** (`ARG ASSET_PATH="/"` in the Dockerfile): a full path
  with a leading slash, e.g. `/21684/`. Baked into every JS/CSS asset URL
  at `vite build` time, for both the root app and every micro-app.
- **Runtime** (a container env var of the same name, e.g. `21684/`, no
  leading slash — the leading slash comes from the literal `/` already in
  `docker/nginx-tpl.conf`'s `location /${ASSET_PATH}`): drives nginx
  routing and `entrypoint.sh`'s "Handle asset path" step, which duplicates
  the whole html tree (root app _and_ every micro-app directory) into
  `/usr/share/nginx/html/${ASSET_PATH}/`.

A micro-app's own build and its generated nginx location block both key off
`$ASSET_PATH` for exactly this reason: if the root app moves under a
prefix, a micro-app must move with it, not stay pinned to the domain root.
Get this wrong and a micro-app's location block silently never matches
under a relocated deployment — requests fall through to the root app's own
SPA fallback instead. (This exact bug existed briefly during development;
verified fixed by simulating the full pipeline locally with both an empty
and a set `ASSET_PATH`.)

## Every image holds every app

Every `apps/*` member is built into every image: production, E2E and the
MR's k8s preview alike. Whether a user is offered an app is decided at
runtime, per app, by the operator's setting (see
[Listing an app in the quick shortcuts](#listing-an-app-in-the-quick-shortcuts)),
not by what the image contains. An app nobody turned on stays hidden: an app
without a setting follows the `user.show_micro_apps` feature, which is off by
default, both in the menu and at its address.

So `apps/micro-app-poc` is reachable at `/micro-app-poc/` (or
`/<mr-id>/micro-app-poc/` under the preview env's `ASSET_PATH`) for staff in
every MR's live k8s preview and every deployment, and for nobody else until
an operator offers it.

## CI coverage

- **`Run apps typecheck and build`** — `yarn apps:typecheck` +
  `yarn apps:build`, gated on changes under `apps/**/*`, `packages/**/*`,
  `package.json`, `yarn.lock`. Vite-level correctness only; doesn't touch
  Docker.
- **`Test docker image build`** — MR-time smoke build (`docker buildx`),
  gated on `Dockerfile`, `docker/**/*`, `apps/**/*` (the Dockerfile builds
  `apps/*` into the image now, so a change there affects the built image).
- **`Build test docker image`** + **`Test k8s deployment`** — the real
  end-to-end check: builds the E2E/preview images and deploys the preview
  one to a live,
  browsable k8s environment at `https://helm-testing.waldur.com/<mr-id>/`.

## Listing an app in the quick shortcuts

The quick shortcuts menu left of the sidebar logo lists the deployment's
micro-apps (**Apps**) above the staff-managed external links (**Links**,
Administration → Quick shortcuts). Both open in a new tab, with the same
external-link icon. The portal and every
micro-app show the same menu: it is `waldur-shell`'s `QuickShortcutsMenu`,
which `AppShell` renders and the portal's `WaldurSidebarBrand` uses. In a
micro-app the portal comes first, to get back, and the app itself is left
out (pass `appName` to `AppShell`). An app that does not pass it looks for
the registry under its own path, finds none, and lists neither the apps
nor the way back to the portal.

Who an app is offered to is the operator's decision, made per app in
**Administration → User interface → Micro-apps**:

| Setting            | Listed for                                                         |
| ------------------ | ------------------------------------------------------------------ |
| none (the default) | the users below while the **`user.show_micro_apps`** feature is on |
| **Off**            | nobody; opening the app shows "This app is not available to you"   |
| **Everyone**       | the users below, whatever `user.show_micro_apps` says              |
| **Selected users** | the users below whom one of the app's feature rules matches        |

A setting lives in the backend (`/api/micro-app-settings/`), its audience in
feature rules keyed `micro_apps.<name>` (`/api/feature-rules/`), and
`/users/me/` answers the result for the signed-in user as `micro_apps`, a
`name -> bool` map of the apps that have a setting. An app without an entry
follows the feature, as every app did before settings existed. Removing a
setting removes its rules too.

Whatever the setting, an app is only ever listed for the users its
`package.json` names:

```json
{
  "waldur": {
    "title": "Provider call desk",
    "description": "Invitations, assessments and awards in calls",
    "icon": "megaphone",
    "visibleTo": {
      "features": ["marketplace.show_call_management_functionality"],
      "roles": ["OFFERING.MANAGER", "OFFERING.EVALUATOR"],
      "positions": [],
      "staffOnly": false
    }
  }
}
```

- **`title`** opts the app in: an app without one is never listed.
- **`icon`** names one of `waldur-shell`'s app icons (`APP_ICONS` in
  `packages/shell/src/appIcons.tsx`). The menu shows the app by it in a
  tinted tile, and the app's sidebar heading carries it too (`appIcon(name)`).
  Without one, or with a name the set lacks, the menu shows the title's
  initials. A new icon is added to that set.
- **`features`**: feature flags (`section.key`) that must all be on.
- **`anyFeatures`**: feature flags of which at least one must be on as
  well, for an app made of modules that each have their own flag. Resilience
  and DR lists `infosystem.resilience` and `infosystem.disaster_recovery`:
  with both off it is not offered, even with `infosystem.enabled` on.
- **`roles`**: the user must hold one of these roles (any scope); empty,
  with no `positions` either, means every signed-in user. Staff and support
  always pass.
- **`positions`**: kinds of expert position on a call, of which the user
  holds one on a call that is not archived; `users/me` answers them as
  `call_positions`. An app is offered for one of its `roles` **or** one of
  its `positions`. Most of a call's experts hold no role a role check would
  find, so an app for them names these:

  | Position          | Held by                                                                                                                                |
  | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
  | `evaluator_role`  | an evaluator role on a proposal (a lead or second rapporteur), not revoked; one still to confirm having no conflict of interest counts |
  | `panel_chair`     | the panel chair or vice-chair of a call or a round, or a panel's chair                                                                 |
  | `expert_contract` | an expert contract on the call, signed or not                                                                                          |
  | `reviewer_pool`   | an accepted place in the call's reviewer pool                                                                                          |

  Like the roles, positions decide what the menu offers, not what the user
  may do: granting a role just to list an app would also grant access, which
  expert contracts must control.

- **`staffOnly`**: staff and support only, whatever `roles` says.

The registry is `micro-apps.json` next to the portal's `index.html`,
written by `scripts/micro-apps-registry.mjs`:

- **In the image**, the Dockerfile runs it after the `apps/*` loop over
  `dist/`, so it lists exactly the apps that image holds. nginx serves it
  uncached (`docker/nginx-tpl.conf`).
- **On the dev server**, the root `vite.config.ts` serves it for every
  `apps/*` member, read again on each request.
- **On a micro-app's standalone dev server** there is none, and the menu
  lists only the links.

The visibility rules are evaluated in the browser from `users/me` (the
user's active roles, `call_positions`, the user's own feature flags and
`micro_apps`) and the runtime feature flags; they decide what the menu offers, not who may use an
app. `AppShell` also shows "not available" to a signed-in user whose
`micro_apps` entry for the app is `false`, or who has no entry for it while
`user.show_micro_apps` is off for them; staff and support can open an app
without an entry, to try it out before offering it. That gate is what keeps
an app nobody turned on from being opened by its address, since every image
holds every app. The gate does not check `visibleTo`, so an app still has to
handle a user it has nothing for, and the backend still decides what the user
may do. The
registry itself is public, like the apps: anyone, signed in or not, can
read every app's name, description and rules, `staffOnly` ones included.

## App settings

An app declares what the operator may set for it under `waldur.settings` in
its `package.json`: which offerings it works with, which sections it shows.
Each setting has a `key`, a `type`, a `label`, an optional `description` and
a `default`:

```json
"settings": [
  {
    "key": "offering_types",
    "type": "offering_type_list",
    "label": "Offering types",
    "description": "The types of offering an inference service is ordered from.",
    "default": ["Marketplace.SiteAgent"]
  }
]
```

The types are `boolean`, `string`, `number`, and three lists of text:
`string_list` (free values), `offering_list` (offering uuids, picked by name)
and `offering_type_list` (offering types). The registry carries the
declarations, so the admin page (Administration → Micro-apps → Edit
settings) offers a form for them. The backend refuses a key the deployed app
does not declare, or a value of the wrong type.

The operator's values are kept on the app's `MicroAppSetting` (`config`),
which holds only the settings changed from their defaults, so a later
release can change a default. An app reads them through
`/users/me/` (`micro_app_config`, for the apps the user may open), merged
with the defaults by waldur-shell's `useMicroAppConfig(appName, declared)`,
inside `AppShell`. Importing the app's own `package.json` gives the
declarations, so the defaults live in one place:

```ts
import manifest from '../package.json';

const DECLARED = manifest.waldur.settings as MicroAppSettingDeclaration[];
const config = useMicroAppConfig('ai-inference', DECLARED);
```

Settings are edited once the app has an operator setting: choose who gets
the app first. The labels are shown as declared, untranslated: they are for
the operator.

## One shared component per kind of data

The portal and every micro-app show one kind of data with one component. A
second version drifts: opened side by side on the same proposals, the
portal, the Expert workspace and the Provider call desk once showed different
text for the same answers, steps and facts.

Before drawing something an app shows, look for it here and in the packages'
own lists ([proposals](../packages/proposals/README.md),
[marketplace](../packages/marketplace/README.md),
[charts](../packages/charts/README.md)):

| Data                                             | Component                                                                                                          | Package              |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | -------------------- |
| Application form answers, read-only              | `ComplianceAnswers`                                                                                                | `waldur-proposals`   |
| A step's form and its answers                    | `StepChecklistForm`, `StepAnswerList`                                                                              | `waldur-proposals`   |
| Any other form's questions and answers           | `ChecklistQuestionInput`, `ChecklistAnswerList`                                                                    | `waldur-projects`    |
| A proposal's facts: call, round, dates, duration | `CallNameRow`, `RoundReferenceRow`, `RoundDeadlineRow`, `ProjectDurationRow`, `SubmittedRow`, …                    | `waldur-proposals`   |
| A call in a grid                                 | `CallCard`                                                                                                         | `waldur-proposals`   |
| A proposal's state, and by when to submit it     | `ProposalStateBadge` in a list, `ProposalBadge`; `SubmissionDeadlineField`                                         | `waldur-proposals`   |
| Starting a proposal, and who may                 | `useCallApplication`, `CreateProposalDialog`                                                                       | `waldur-proposals`   |
| Where a proposal is in its workflow              | `WorkflowTimeline`                                                                                                 | `waldur-proposals`   |
| A step's contributions                           | `StepContributionsTable`, `ContributionRowDetails`, `ContributionRowActions`                                       | `waldur-proposals`   |
| What earlier steps produced, released reports    | `StepInputsList`, `ReleasedReportBody`                                                                             | `waldur-proposals`   |
| Attached files, and one to download              | `AttachmentsList`, `AttachmentItem`, `FileDownloader`; `DocumentationFiles` (`waldur-proposals`) for a proposal    | `waldur-form`        |
| Filling in an application                        | `ProposalDraftForm`, `ProjectDetailsCard`, `ComplianceFormCard`, `ComplianceCardView`, `ResourceRequestsStep`      | `waldur-proposals`   |
| A submitted proposal's details and form answers  | `ProjectDetailsSummary`, `ComplianceSummary`                                                                       | `waldur-proposals`   |
| Resources a proposal asks for, and awards        | `useProposalResourceRows`, `RequestedLinesCell`, `AmountsComparison`, `OrderAwardLimits`                           | `waldur-proposals`   |
| An expert's profile                              | `useReviewerProfile`, `ReviewerExpertiseList`, `ReviewerPublicationsList`                                          | `waldur-proposals`   |
| A call's workflow steps, roles and mail rules    | `WorkflowStepsSection`, `CallProposalRolesSection`, `NotificationRulesTable`                                       | `waldur-proposals`   |
| An offering's options                            | `OptionsForm`, `OptionValue`                                                                                       | `waldur-marketplace` |
| A plan's amounts and prices                      | `TabbedPlanComponents`, `useOrderPrices`                                                                           | `waldur-marketplace` |
| An order waiting for approval                    | `useOrderRequest`, `OrderRequestButtons`                                                                           | `waldur-marketplace` |
| The people of a team, their roles                | `TeamTable`, `RoleBadge`; `ProposalTeamSection`, `TeamMembersList`, `AddMemberDialog` (`waldur-proposals`)         | `waldur-projects`    |
| Invitations to a team                            | `InviteDialog`, `InvitationMenu`, `InvitationDetails`; `TeamInvitationsList` (`waldur-proposals`) for a call       | `waldur-projects`    |
| Creating a project                               | `AddProjectAction`, `ProjectCreateDialog`                                                                          | `waldur-projects`    |
| An infosystem's parts, costs and recovery        | `TopologyGraph`, `EnvironmentKindBadge`, `ProtectionStatusBadge`, …                                                | `waldur-infosystem`  |
| Buckets and objects                              | `S3Browser`                                                                                                        | `waldur-s3-browser`  |
| Usage against a limit                            | `UsageMeter`, `UsageInline`                                                                                        | `waldur-layout`      |
| A chart the backend describes                    | `ChartSpecView`                                                                                                    | `waldur-charts`      |
| Money, dates, sizes, yes/no and lists in a row   | `useFormatMoney` (`waldur-shell`); `formatDateValue`, `formatFileSizeValue`, `formatBooleanValue`, … (`waldur-ui`) | see left             |
| A status                                         | `StatusBadge` with a map, or `createStatusBadge`                                                                   | `waldur-ui`          |
| An object as a card with its logo or initials    | `ModelCard1`, `ImagePlaceholder`                                                                                   | `waldur-ui`          |
| A field of the user's own profile                | `getProfileField`, `profileFieldLabel`                                                                             | `waldur-form`        |

An app keeps its own pages, its navigation and the choice of which fields it
shows. For the rest:

- **It exists:** use it. If it lacks something, add that to the shared
  component, so the portal gets it too. The portal's look is the default.
- **It exists in the portal's `src/` only:** move it to the package that fits,
  and have the portal render it from there in the same merge request. The
  steps are in "Moving code here" in the
  [proposals README](../packages/proposals/README.md).
- **It is new, and another app or the portal could show it:** write it in a
  package, and add it to the table above.

A merge request that changes how something looks shows it before and after.

`waldur-custom/no-shared-component-copy` reports a component or hook in an app
that has the name of one a package exports (see "Shared component guard" in
[code-quality.md](code-quality.md)). It cannot see a copy under another name,
nor a copied helper or constant: those are for review.

## Adding a new micro-app

1. Create `apps/<name>/` — `package.json` (with `dev`/`build`/`typecheck`
   scripts and its own `vite`/`typescript` deps), `index.html` (with
   `<meta name="api-url" content="%VITE_API_URL%">`, same as the root
   app's, and
   `<link rel="icon" href="%VITE_API_URL%api/icons/favicon/" vite-ignore>`
   for the deployment's favicon; `vite-ignore` stops Vite putting the app's
   base path in front of it), `vite.config.ts` (own dev port — check
   `.claude/launch.json` and
   existing `apps/*` for ports already taken), `tsconfig.json`.
2. Add `waldur-shell` as a dependency, start the app with
   `mountMicroApp()` from `src/main.tsx` (after its CSS imports), and
   compose `<AppShell>` for the page chrome — see
   `apps/provider-calls/src/main.tsx` and `App.tsx` for the reference
   wiring. Skip this only if the
   new app genuinely needs different chrome, not just different nav
   content (`AppShell` already takes nav items/page content as props).
   Add `waldurBootSplash()` from `waldur-boot-splash/vite` to its
   `vite.config.ts` plugins for the shared boot splash (see
   [Boot splash](#boot-splash)); `AppShell` takes it down once the app is
   bootstrapped.
   Build the pages from `waldur-layout` and route with `createAppRouter`
   (see above).
   `AppShell` also hosts dialogs: page content opens them with `useModal()`
   / `confirm()` from `waldur-ui`, as in the main app (see
   [modals.md](modals.md)). `mountMicroApp()` already provides the query
   client `useManagedMutation` and the tables need.
   Data the portal or another app already shows is drawn by the shared
   component: see
   [One shared component per kind of data](#one-shared-component-per-kind-of-data).
3. It ships in every image; nobody but staff and support can open it until
   an operator offers it or turns on `user.show_micro_apps` (see
   [Every image holds every app](#every-image-holds-every-app)).
4. To list it in the quick shortcuts, give its `waldur` block a `title`
   (and `description`, `visibleTo`), and pass its directory name as
   `appName` to `AppShell` — see
   [Listing an app in the quick shortcuts](#listing-an-app-in-the-quick-shortcuts).
5. That's it for Dockerfile/nginx/`entrypoint.sh`/CI — all four scan for
   `apps/*` content, none hand-list app names.
6. Optional, for local dev convenience: add an entry to `.claude/launch.json`
   (both the repo-root one and, if working from the `waldur-claude-workspace`
   hub, its own hub-level copy — these can drift out of sync since nothing
   keeps them in sync automatically) so `preview_start` can launch it by
   name.

## Known gaps / follow-ups

- **`.claude/launch.json` isn't part of the zero-touch convention.** It's a
  static list read by an external tool, one port per entry — a new
  micro-app still needs a hand-added entry there, and the hub-level and
  repo-level copies can drift.
- **`waldur-shell` only dedupes chrome _composition_, not `packages/ui`'s
  primitives themselves.** A genuinely different micro-app (a different
  chrome shape entirely, not just different nav items) is still real,
  independent evidence about those primitives' own portability — see
  `apps/micro-app-poc/README.md`'s "Shared app-shell" section for what
  `waldur-shell` covers versus what stays each app's own responsibility.
- **One shared image vs. one image per micro-app.** Today every micro-app
  is coupled to the root app's release cadence (a micro-app change forces a
  full homeport rebuild/redeploy). True per-micro-app deploy independence
  would mean separate images (still reusing the manifest-prune install
  trick) composed at the ingress/Helm layer instead of in this
  repo's `nginx-tpl.conf` — real infra work, only worth it once independent
  deploy cadence is an actual requirement.
