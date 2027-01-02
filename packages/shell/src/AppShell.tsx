import {
  CaretLeftIcon,
  ListIcon,
  QuestionIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';
import { CSSProperties, ReactNode, useEffect, useMemo, useState } from 'react';
import { useBootSplashDismiss } from 'waldur-boot-splash/react';
import { translate } from 'waldur-i18n-runtime';
import { NotificationProvider } from 'waldur-notifications';
import type { RuntimeConfigData } from 'waldur-runtime-config';
import {
  ConfirmModalRoot,
  EmptyState,
  IconButton,
  ModalProvider,
  ModalRoot,
  BreadcrumbsProvider,
  BreadcrumbTrail,
  buttonVariants,
  Sidebar,
  SidebarAppHeader,
  SidebarAppHeaderProps,
  SidebarBrand,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  TopBar,
  useBreadcrumbItems,
  useSidebar,
  cn,
} from 'waldur-ui';

import { AccountGate } from './AccountGate';
import { getAccountStep } from './accountStep';
import { whenMicroAppBootstrapped } from './bootstrap';
import { AppFeedbackButton } from './MicroAppFeedback';
import {
  hasMicroAppFeatures,
  isMicroAppOffered,
  mergeFeatureFlags,
  portalBase,
  useExternalLinks,
  useMicroAppEntry,
  isFeatureOn,
  NOTIFICATION_INBOX_FEATURE,
} from './microApps';
import { NotificationsButton } from './NotificationsButton';
import { portalUrl } from './portalUrl';
import { QuickShortcutsMenu, useAppShortcuts } from './QuickShortcutsMenu';
import { ReauthenticationRoot } from './reauthentication/ReauthenticationRoot';
import { ShellErrorBoundary } from './ShellErrorBoundary';
import { getSidebarLogoSources, SidebarLogo } from './SidebarLogo';
import {
  CurrentUserProvider,
  useCurrentUser,
  useCurrentUserSettled,
} from './useCurrentUser';
import { UserMenu } from './UserMenu';
import { ShellLanguageProvider } from './useShellLanguage';
import { ShellThemeProvider, useShellTheme } from './useShellTheme';

// Above dialogs, as in the portal, or an error raised in one is hidden
// behind it.
const TOAST_STYLE: CSSProperties = { zIndex: 'var(--z-index-toast)' };

/** The top bar's link back to a page of the portal. */
export interface AppShellBackLink {
  href: string;
  label: string;
}

export interface AppShellProps {
  /** Rendered centered in the sidebar's brand row (SidebarBrand), above
   * sidebarHeader. By default the deployment's own sidebar logo (its
   * SIDEBAR_LOGO settings, as in the portal), linking to the portal's
   * profile page. The row itself, and with it the sidebar's collapse
   * toggle, renders either way. */
  logo?: ReactNode;
  /** The app's directory under apps/ (e.g. "provider-calls"). The quick
   * shortcuts menu leaves it out of its Apps group and offers the portal
   * instead, to get back. */
  appName?: string;
  /** Replaces the quick shortcuts menu (micro-apps, then the staff-managed
   * links) with a plain button calling this. */
  onShortcutsClick?: () => void;
  /** Which app this is and what it is for, at the top of the sidebar: the
   * same heading in every micro-app (`SidebarAppHeader`). Its title and
   * description read best as the app's `waldur.title` and
   * `waldur.description`, which the quick shortcuts list it by. */
  app?: SidebarAppHeaderProps;
  /** More SidebarHeader content, under `app`: a picker such as a
   * SidebarModeCard, for an app with modes to switch between. */
  sidebarHeader?: ReactNode;
  /** SidebarSection/SidebarNavItem tree — app-specific nav structure. */
  sidebarContent: ReactNode;
  /** A way back to where the app was opened from, at the start of the top
   * bar: the portal's "Go back", pointing at a fixed page. Omit for none. */
  backLink?: AppShellBackLink;
  /** The already-built org/customer switcher (an OrgSwitcher + its menu
   * content) — org data is inherently app-specific, so this slot takes the
   * finished element rather than raw data, the same way TopBar's own
   * left/center/right slots do. Omit for an app with no org switcher. */
  orgSwitcher?: ReactNode;
  /** The top bar's middle: an app's own search. By default the trail its
   * pages set (PageHeader's `breadcrumbs`, or useBreadcrumbs). */
  topBarCenter?: ReactNode | null;
  /** The Apps and Help buttons show only for an app that passes a handler. */
  onAppsClick?: () => void;
  onHelpClick?: () => void;
  /** Where the user menu's "Log out" goes: the portal's logout page, which
   * signs out at the backend (and the identity provider, if any) and clears
   * the stored token. Omit, and the menu offers no "Log out". */
  logoutHref?: string;
  /** No default Waldur footer design exists yet (the
   * app has none either) — this is a structural slot for whenever one is,
   * not an extracted duplicate. Renders below the scrollable content area,
   * outside its overflow-y-auto, so it stays visible while content scrolls. */
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * The chrome every micro-app shares: the Sidebar/TopBar/content-area layout
 * skeleton, plus TopBar's right-side cluster (Apps/Help/Notifications/
 * UserMenu). Current user, theme and language are no longer props — each is
 * constructed once inside AppShell itself (CurrentUserProvider/
 * ShellThemeProvider/ShellLanguageProvider, one per concern rather than a
 * single combined context, matching how each was already an independent
 * hook) since none of them need anything app-specific: theme/language read
 * shared storage/singletons bootstrapMicroApp() already wired up, and
 * currentUser is the same authenticated /users/me/ call regardless of which
 * micro-app is asking. An app that previously called useShellTheme() or an
 * app-local useCurrentUser() itself just to hand the result to this
 * component no longer needs to — see OrgDashboardMock.tsx. UserMenu itself
 * reads all three hooks directly (see its own comment) rather than
 * AppShellContent computing them just to pass them one level down — the
 * same three exported hooks (useCurrentUser/useShellTheme/useShellLanguage)
 * work the same way for any other page content nested inside children,
 * since they're all real descendants of these providers.
 *
 * The sidebar's brand row (SidebarBrand: quick-shortcuts button, logo
 * slot, collapse toggle) is part of that chrome and always renders, even
 * for an app that passes no logo and no sidebarHeader — it carries the
 * only collapse toggle now, so an app can't end up with a collapsed rail
 * it has no control to reopen. That toggle used to sit in the TopBar's
 * left slot instead; it moved next to the thing it collapses, matching
 * both the sidebar mockup and waldur-homeport's own sidebar
 * (src/navigation/sidebar/BrandName.tsx), whose header row has the same
 * three controls.
 *
 * Nav content, the sidebar's own header, the org switcher, and all page
 * content stay the caller's responsibility — see each remaining prop's own
 * comment for why those genuinely can't move in here the same way.
 * children is wrapped in ShellErrorBoundary (see its own comment): a crash
 * in one page's content shows a fallback there while the chrome around it
 * — Sidebar/TopBar/UserMenu — stays usable.
 *
 * Calls translate() directly for its own chrome strings (waldur-shell
 * already depends on waldur-i18n-runtime for loadSharedLocale()/
 * LanguageUtilsService, so this isn't a new dependency) — no labels prop.
 * UserMenu does the same internally now; see its own comment for why that
 * package's earlier "no i18n dependency" boundary was dropped.
 */
export function AppShell(props: AppShellProps) {
  // The boot splash stays until the app is bootstrapped, so the switch from
  // the default look to the tenant's brand, font and language happens behind
  // it; pages then show their own loading states.
  const [bootstrapped, setBootstrapped] = useState(false);
  const [runtimeConfig, setRuntimeConfig] = useState<RuntimeConfigData>();
  useEffect(() => {
    let mounted = true;
    void whenMicroAppBootstrapped().then((config) => {
      if (!mounted) return;
      setBootstrapped(true);
      setRuntimeConfig(config as RuntimeConfigData | undefined);
    });
    return () => {
      mounted = false;
    };
  }, []);
  useBootSplashDismiss(bootstrapped);
  return (
    <CurrentUserProvider>
      <ShellThemeProvider>
        <ShellLanguageProvider>
          <AppShellContent
            {...props}
            bootstrapped={bootstrapped}
            runtimeConfig={runtimeConfig}
          />
        </ShellLanguageProvider>
      </ShellThemeProvider>
    </CurrentUserProvider>
  );
}

/**
 * Opens the sidebar where it is a drawer. Below the sidebar's mobile
 * breakpoint the sidebar, collapse toggle (SidebarBrand) included, lives in
 * a closed Sheet, so without this nothing on screen can open it. Same
 * control as waldur-homeport's header toggle (AppHeader.tsx).
 */
function MobileSidebarToggle() {
  const { isMobile, openMobile, toggleSidebar } = useSidebar();
  if (!isMobile) return null;
  return (
    <IconButton
      label={translate('Toggle navigation menu')}
      aria-expanded={openMobile}
      onClick={toggleSidebar}
      icon={<ListIcon weight="bold" />}
      iconSize="lg"
      // Half a step into the bar's padding, as in waldur-homeport.
      className="-ms-[0.5rem]"
    />
  );
}

/**
 * The org switcher, first in the bar beside the open sidebar: pulled back by
 * its own padding so its badge lines up with the page below, as
 * waldur-homeport's header items are. Behind the phone toggle it keeps it.
 */
function LeadingSwitcher({
  children,
  first,
}: {
  children: ReactNode;
  /** Nothing before it in the bar, such as a back link. */
  first: boolean;
}) {
  const { isMobile } = useSidebar();
  return (
    // data-slot: the breadcrumbs' divider shows only while this holds a
    // switcher. ScopeSwitcher draws nothing without a scope (no provider, no
    // organisation), and an empty wrapper then hides.
    <div
      data-slot="org-switcher"
      className={cn(
        'flex min-w-0 empty:hidden',
        !isMobile && first && '-ms-1.5',
      )}
    >
      {children}
    </div>
  );
}

/**
 * Back to the page the app was opened from, shaped as the portal's "Go back"
 * (AppHeader.tsx): a caret and a label. On a phone only the caret shows, the
 * label staying its accessible name.
 */
function BackLink({ href, label }: AppShellBackLink) {
  const { isMobile } = useSidebar();
  return (
    <a
      href={href}
      className={cn(
        buttonVariants({ variant: 'text-primary', size: 'md' }),
        // First in the bar beside the open sidebar: pulled back by its own
        // padding, so the caret lines up with the page below.
        // A button, not a text link: no underline on hover.
        'shrink-0 text-base no-underline hover:no-underline',
        !isMobile && '-ms-3',
      )}
    >
      <CaretLeftIcon size={18} weight="bold" className="shrink-0" />
      <span className="max-sm:sr-only">{label}</span>
    </a>
  );
}

/**
 * The trail pages set with useBreadcrumbs (PageHeader's `breadcrumbs`), in
 * the top bar as in waldur-homeport's header (BreadcrumbMain). On a phone
 * the bar has no room beside the switcher, so the trail gets a bar of its
 * own under it (`phone`), as there.
 */
function ShellBreadcrumbs({ phone = false }: { phone?: boolean }) {
  const { isMobile } = useSidebar();
  if (!useBreadcrumbItems().length || phone !== isMobile) return null;
  return (
    <div
      className={
        phone
          ? 'flex h-14 shrink-0 items-center overflow-hidden border-b border-secondary bg-primary px-4'
          : cn(
              // At the bar's padding alone, in line with the page below; beside
              // a shown switcher, whose own 6px padding is part of the space,
              // 16px each side of the divider.
              'flex min-w-0 grow items-center gap-4 overflow-hidden',
              '[header:has([data-slot=org-switcher]:not(:empty))_&]:ms-2.5',
            )
      }
    >
      {phone ? null : (
        // Between the organisation switcher and the trail, as the portal's
        // header divides its own groups; only while a switcher is shown.
        <span
          aria-hidden="true"
          className="hidden h-10 shrink-0 self-center border-r border-secondary [header:has([data-slot=org-switcher]:not(:empty))_&]:block"
        />
      )}
      <BreadcrumbTrail />
    </div>
  );
}

/**
 * The deployment's sidebar logo, from its branding settings and the
 * current theme, linking to the portal's profile page as the portal's own
 * logo does.
 */
function BrandLogo({
  appName,
  runtimeConfig,
}: {
  appName?: string;
  runtimeConfig?: RuntimeConfigData;
}) {
  const { theme } = useShellTheme();
  const settings = runtimeConfig?.plugins?.WALDUR_CORE ?? {};
  const { logo, mobileLogo } = getSidebarLogoSources(settings, theme);
  const content = (
    <SidebarLogo
      logo={logo}
      mobileLogo={mobileLogo}
      title={settings.SHORT_PAGE_TITLE}
    />
  );
  return appName ? (
    <a href={portalUrl(appName, '/profile/')}>{content}</a>
  ) : (
    content
  );
}

/** Where the app is served (Vite's BASE_URL), read without assuming the
 * app's tsconfig has Vite's client types. */
const appBaseUrl = () =>
  (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

function AppShellContent({
  logo,
  appName,
  onShortcutsClick,
  bootstrapped,
  runtimeConfig,
  app,
  sidebarHeader,
  sidebarContent,
  orgSwitcher,
  backLink,
  topBarCenter,
  onAppsClick,
  onHelpClick,
  logoutHref,
  footer,
  children,
}: AppShellProps & {
  bootstrapped: boolean;
  runtimeConfig?: RuntimeConfigData;
}) {
  const currentUser = useCurrentUser();
  const viewer = useMemo(
    () =>
      currentUser
        ? {
            isStaff: currentUser.isStaff,
            isSupport: currentUser.isSupport,
            roleNames: currentUser.roleNames,
            positions: currentUser.positions,
            microApps: currentUser.microApps,
          }
        : null,
    [currentUser],
  );
  const features = useMemo(
    () => mergeFeatureFlags(runtimeConfig?.FEATURES, currentUser?.features),
    [runtimeConfig?.FEATURES, currentUser?.features],
  );
  const userSettled = useCurrentUserSettled();
  // The app is not offered to the signed-in user (switched off, or nobody
  // turned it on): say so rather than render pages whose menu entry the user
  // was never shown. Until
  // /users/me/ answers, an app's pages wait, so they neither flash nor start
  // their requests for a user the app turns out to be off for.
  // Its navigation and switcher go too: they would change nothing.
  const registry = useMicroAppEntry(portalBase(appBaseUrl(), appName), appName);
  // Opened by its address, an app also needs the features it lists in the
  // registry (visibleTo.features), as its quick shortcut does: switched off
  // for the user, it is not offered, whoever they are.
  const offered =
    !viewer ||
    (isMicroAppOffered(appName, viewer, features) &&
      (!registry.entry || hasMicroAppFeatures(registry.entry, features)));
  // The terms are not accepted, or the profile is incomplete: that comes
  // before any page of the app, as in the portal, and its navigation goes as
  // well.
  const accountStep = getAccountStep(
    currentUser,
    runtimeConfig?.plugins?.WALDUR_CORE?.ENABLED_USER_PROFILE_ATTRIBUTES,
  );
  const usable = offered && !accountStep;
  const waitingForUser =
    Boolean(appName) &&
    (!userSettled ||
      !registry.loaded ||
      // Which missing fields count is in the configuration.
      (!bootstrapped && Boolean(currentUser?.missingProfileFields.length)));
  const appShortcuts = useAppShortcuts({
    baseUrl: appBaseUrl(),
    currentApp: appName,
    viewer,
    features,
    portalTitle: runtimeConfig?.plugins?.WALDUR_CORE?.SHORT_PAGE_TITLE,
  });
  const links = useExternalLinks(!onShortcutsClick && Boolean(currentUser));
  const brandLogo = logo ?? (
    <BrandLogo appName={appName} runtimeConfig={runtimeConfig} />
  );
  return (
    // The app's dialog host: page content opens dialogs with useModal() /
    // ModalService and confirm(), as in waldur-homeport, and the two roots
    // render them, with a crash inside one caught like a page's.
    <ModalProvider>
      <BreadcrumbsProvider>
        {/* Standalone, not a wrapper — NotifyService/useNotify write to
          toastStore directly rather than through this subtree, the same
          way waldur-homeport's own NotificationContainer is a sibling of
          UIView rather than its ancestor. Every micro-app gets a working
          toast stack for free, matching ShellErrorBoundary below. */}
        <NotificationProvider viewportStyle={TOAST_STYLE} />
        <SidebarProvider
          // `page`, the whole window as in the portal (Layout.tsx): waldur-ui's
          // page-* breakpoints (StepperLayout, tables) measure it.
          className="@container/page h-svh w-full text-primary"
          style={{ backgroundColor: 'var(--page-bg)' }}
        >
          <Sidebar>
            <SidebarHeader className="gap-4">
              {onShortcutsClick ? (
                <SidebarBrand
                  logo={brandLogo}
                  onShortcutsClick={onShortcutsClick}
                  shortcutsLabel={translate('Quick shortcuts')}
                />
              ) : (
                <QuickShortcutsMenu
                  apps={appShortcuts}
                  links={links}
                  triggerClassName="group-data-[collapsible=icon]/panel:hidden"
                >
                  {(trigger) => (
                    <SidebarBrand
                      logo={brandLogo}
                      shortcutsButton={trigger}
                      shortcutsLabel={translate('Quick shortcuts')}
                    />
                  )}
                </QuickShortcutsMenu>
              )}
              {app ? <SidebarAppHeader {...app} /> : null}
              {usable ? sidebarHeader : null}
            </SidebarHeader>
            <SidebarContent>{usable ? sidebarContent : null}</SidebarContent>
          </Sidebar>

          <SidebarInset className="min-h-0">
            <TopBar
              left={
                <>
                  <MobileSidebarToggle />
                  {usable && backLink ? <BackLink {...backLink} /> : null}
                  {usable && orgSwitcher ? (
                    <LeadingSwitcher first={!backLink}>
                      {orgSwitcher}
                    </LeadingSwitcher>
                  ) : null}
                </>
              }
              // Only what works: an app's own search or breadcrumbs here, and
              // the Apps and Help buttons only for an app that
              // handles them. A search field that searches nothing, or a button
              // that does nothing, is worse than none.
              center={topBarCenter ?? <ShellBreadcrumbs />}
              right={
                // TopBar leaves spacing between actions to the caller.
                <div className="flex items-center gap-2">
                  {onAppsClick ? (
                    <IconButton
                      icon={<SquaresFourIcon size={18} weight="bold" />}
                      label={translate('Apps')}
                      className="hidden sm:flex"
                      onClick={onAppsClick}
                    />
                  ) : null}
                  {onHelpClick ? (
                    <IconButton
                      icon={<QuestionIcon size={18} weight="bold" />}
                      label={translate('Help')}
                      className="hidden sm:flex"
                      onClick={onHelpClick}
                    />
                  ) : null}
                  {appName &&
                  isFeatureOn(features, NOTIFICATION_INBOX_FEATURE) ? (
                    <NotificationsButton
                      onClick={() =>
                        window.location.assign(
                          portalUrl(appName, '/profile/notifications/'),
                        )
                      }
                    />
                  ) : null}
                  <AppFeedbackButton appName={appName} />
                  <UserMenu logoutHref={logoutHref} />
                </div>
              }
            />

            {/* The page scrolls here, below the top bar, so sticky page
              content (StepperLayout's column) sticks at this pane's top
              and is as tall as the pane: a size container, whose height
              `100cqh` then is. Size containment also makes the pane the
              containing block of `position: fixed` content inside it, so
              such content belongs in a portal (dialogs, menus and toasts
              already are). */}
            <ShellBreadcrumbs phone />
            <div
              // An in-page nav (StepNav, ScrollSpyNav) scrolls this pane, not
              // the window: pass it as `container="[data-slot=shell-scroll]"`.
              data-slot="shell-scroll"
              // `relative`: text for screen readers is placed absolutely, and
              // would otherwise make the window scroll as well as the pane.
              className="relative flex flex-1 flex-col overflow-y-auto [container-type:size] [--layout-sticky-top:0px] [--layout-sticky-height:100cqh]"
            >
              <ShellErrorBoundary>
                {waitingForUser ? null : usable ? (
                  children
                ) : offered ? (
                  <AccountGate
                    appName={appName}
                    pending={accountStep}
                    protectedMethods={
                      runtimeConfig?.plugins?.WALDUR_CORE
                        ?.PROTECT_USER_DETAILS_FOR_REGISTRATION_METHODS
                    }
                  />
                ) : (
                  <EmptyState
                    className="m-auto"
                    title={translate('This app is not available to you')}
                    message={translate(
                      'Your administrator has not enabled it for your account.',
                    )}
                    data-testid="micro-app-not-available"
                  />
                )}
              </ShellErrorBoundary>
            </div>
            {footer}
          </SidebarInset>
        </SidebarProvider>
        <ModalRoot errorBoundary={ShellErrorBoundary} />
        <ConfirmModalRoot errorBoundary={ShellErrorBoundary} />
        <ReauthenticationRoot />
      </BreadcrumbsProvider>
    </ModalProvider>
  );
}
