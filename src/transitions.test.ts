import { RejectType } from '@uirouter/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockIsAuthenticated = vi.fn();
const mockIsCurrentUserValid = vi.fn();
const mockGetCurrentUser = vi.fn();
const mockNeedsPasskeyEnrollment = vi.fn();
const mockGroupInvitationTokenSet = vi.fn();
const mockRedirectStorageSet = vi.fn();
const mockTarget = vi.fn();
const mockGo = vi.fn();
const mockGetState = vi.fn();
const mockGetCustomer = vi.fn();
const mockGetAsync = vi.fn();
const mockTrackPageView = vi.fn();
const mockAcceptReturn = vi.fn();
const mockReturnWithSession = vi.fn();

const onBeforeHandlers: Array<{ criteria: any; callback: any }> = [];
const onStartHandlers: Array<{ criteria: any; callback: any }> = [];
const onSuccessHandlers: Array<{ criteria: any; callback: any }> = [];
const onErrorHandlers: Array<{ criteria: any; callback: any }> = [];

// Like UI-Router's, registering a hook returns the function that removes it.
const register = (handlers: any[], hook: any) => {
  handlers.push(hook);
  return () => {
    const index = handlers.indexOf(hook);
    if (index !== -1) {
      handlers.splice(index, 1);
    }
  };
};

vi.mock('@/store/store', () => ({
  default: { dispatch: vi.fn(), getState: (...args) => mockGetState(...args) },
}));

vi.mock('./customer/utils', () => ({
  getCustomer: (...args) => mockGetCustomer(...args),
}));

vi.mock('./core/matomo', () => ({
  MatomoInstance: { trackPageView: (...args) => mockTrackPageView(...args) },
}));

vi.mock('./auth/AuthService', () => ({
  isAuthenticated: (...args) => mockIsAuthenticated(...args),
  clearAuthCache: vi.fn(),
}));

// A 401 clears the cached session on its way to the login page.
vi.mock('./auth/authNavigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./auth/authNavigation')>()),
  clearAuthCache: vi.fn(),
  acceptReturnWithSession: () => mockAcceptReturn(),
  returnWithSession: () => mockReturnWithSession(),
}));

vi.mock('./core/StorageManager', () => ({
  GroupInvitationTokenStorage: {
    set: (...args) => mockGroupInvitationTokenSet(...args),
  },
  RedirectStorage: { set: (...args) => mockRedirectStorageSet(...args) },
  BlockedNavigationStorage: { set: vi.fn(), get: vi.fn(), remove: vi.fn() },
}));

vi.mock('./core/utils', () => ({
  cleanObject: (obj) => obj,
}));

vi.mock('./error/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./error/utils')>()),
  setPrevParams: vi.fn(),
  setPrevState: vi.fn(),
}));

vi.mock('./features/connect', () => ({
  isFeatureVisible: vi.fn(() => false),
}));

vi.mock('./FeaturesEnums', () => ({
  MarketplaceFeatures: {},
}));

vi.mock('./router', () => ({
  router: {
    transitionService: {
      onBefore: (criteria, callback) =>
        register(onBeforeHandlers, { criteria, callback }),
      onStart: (criteria, callback) =>
        register(onStartHandlers, { criteria, callback }),
      onSuccess: (criteria, callback) =>
        register(onSuccessHandlers, { criteria, callback }),
      onError: (criteria, callback) =>
        register(onErrorHandlers, { criteria, callback }),
    },
    urlService: { path: vi.fn(() => '/') },
    // No state is registered, so the feature gate sees every state as visible.
    stateRegistry: { get: vi.fn(() => undefined) },
  },
}));

vi.mock('./user/UsersService', () => ({
  UsersService: {
    getCurrentUser: (...args) => mockGetCurrentUser(...args),
  },
  // The guard validates the resolved user through resolvePostLoginTarget,
  // which calls the synchronous isUserValid.
  isUserValid: (...args) => mockIsCurrentUserValid(...args),
}));

// The passkey guard shares the profile-validity hook, so every test through
// that hook now resolves a user. Default to one that needs nothing, so the
// existing cases keep testing what they were written to test.
vi.mock('./user/passkeys/enforcement', () => ({
  needsPasskeyEnrollment: (...args) => mockNeedsPasskeyEnrollment(...args),
}));

import { isFeatureVisible } from './features/connect';
import {
  setDocumentTitle,
  setDocumentTitleUnread,
} from './navigation/documentTitle';
import { attachTransitions } from './transitions';

function createMockTransition(
  toStateName: string,
  params: any = {},
  // The destination path UI-Router builds for the transition, ancestors
  // included. Nodes carry the resolvables the deep-link hook looks for.
  treeChangesTo: any[] = [],
  data: object = {},
) {
  return {
    to: () => ({ name: toStateName, data, params: () => params }),
    from: () => ({ name: '' }),
    params: (type?: string) => (type === 'from' ? {} : params),
    treeChanges: () => ({ to: treeChangesTo }),
    router: {
      stateService: {
        target: (...args) => mockTarget(...args),
        go: (...args) => {
          mockGo(...args);
          // The hook attaches .catch() to whatever go() returns.
          return Promise.resolve();
        },
      },
      stateRegistry: { get: vi.fn() },
    },
    injector: () => ({ getAsync: (...args) => mockGetAsync(...args) }),
    options: () => ({}),
  };
}

describe('Profile validity transition guard', () => {
  let profileValidityHook: any;

  beforeEach(() => {
    vi.clearAllMocks();
    onBeforeHandlers.length = 0;
    onStartHandlers.length = 0;
    onSuccessHandlers.length = 0;
    onErrorHandlers.length = 0;

    mockIsAuthenticated.mockReturnValue(true);
    // Defaults that preserve what the pre-existing cases test: a user is
    // resolvable and does not owe a passkey, so the hook falls through to the
    // profile-validity check as before.
    mockGetCurrentUser.mockResolvedValue({ username: 'alice' });
    mockNeedsPasskeyEnrollment.mockReturnValue(false);

    attachTransitions();

    // The profile validity hook is the first onBefore with a `to` criteria function
    profileValidityHook = onBeforeHandlers.find(
      (h) => typeof h.criteria.to === 'function',
    );
    expect(profileValidityHook).toBeTruthy();
  });

  describe('allowed states bypass profile check', () => {
    const allowedStates = [
      'profile-manage',
      'profile-manage-container',
      'about',
      'about.tos',
      'about.privacy',
      'errorPage',
      'errorPage.notFound',
      'errorPage.serverError',
      'invitation-accept',
      'invitation-approve',
      'invitation-reject',
      'chat-email-unsubscribe',
      'supportFeedback',
      'user-email-change',
      'login',
      'logout',
      'home.login_completed',
      'home.oauth_login_completed',
      'home.login_failed',
      'home.logout_completed',
      'home.logout_failed',
    ];

    it.each(allowedStates)(
      'should allow navigation to "%s" without profile check',
      async (stateName) => {
        const transition = createMockTransition(stateName);
        const result = await profileValidityHook.callback(transition);

        expect(result).toBeUndefined();
        expect(mockIsCurrentUserValid).not.toHaveBeenCalled();
        expect(mockTarget).not.toHaveBeenCalled();
      },
    );
  });

  describe('protected states require valid profile', () => {
    it('should allow navigation when profile is valid', async () => {
      mockIsCurrentUserValid.mockReturnValue(true);
      const transition = createMockTransition('profile.details');

      const result = await profileValidityHook.callback(transition);

      expect(mockIsCurrentUserValid).toHaveBeenCalled();
      expect(result).toBeUndefined();
    });

    it('should redirect to profile-manage when profile is invalid', async () => {
      mockIsCurrentUserValid.mockReturnValue(false);
      mockTarget.mockReturnValue('redirect');
      const transition = createMockTransition('profile.details');

      const result = await profileValidityHook.callback(transition);

      expect(mockTarget).toHaveBeenCalledWith('profile-manage');
      expect(result).toBe('redirect');
    });

    it('should redirect to errorPage.serverError on API failure', async () => {
      mockGetCurrentUser.mockRejectedValue(new Error('Network error'));
      mockTarget.mockReturnValue('error-redirect');
      const transition = createMockTransition('organization.dashboard');

      const result = await profileValidityHook.callback(transition);

      expect(mockTarget).toHaveBeenCalledWith('errorPage.serverError');
      expect(result).toBe('error-redirect');
    });

    // An expired token answers the user request with 401. The response
    // interceptor logs out and navigates to `login` itself; a redirect from
    // this hook on top of that enters `login` twice, and the surplus view
    // config keeps the landing page on screen after the next successful
    // login. The hook must abort and only remember the destination.
    it('aborts without redirecting when the token was cleared during the request', async () => {
      mockGetCurrentUser.mockImplementation(() => {
        mockIsAuthenticated.mockReturnValue(false);
        return Promise.reject(new Error('401'));
      });
      const transition = createMockTransition('organization.dashboard', {
        uuid: 'abc',
      });

      window.sessionStorage.setItem(
        'waldur/auth/next',
        `${window.location.origin}/ai-inference/`,
      );

      const result = await profileValidityHook.callback(transition);

      expect(result).toBe(false);
      expect(mockTarget).not.toHaveBeenCalled();
      expect(mockRedirectStorageSet).toHaveBeenCalledWith({
        toState: 'organization.dashboard',
        toParams: { uuid: 'abc' },
      });
      // The portal page is the newer intent than a micro-app's request.
      expect(window.sessionStorage.getItem('waldur/auth/next')).toBeNull();
    });
  });

  describe('passkey enforcement guard', () => {
    it('sends a privileged account with no passkey to the interstitial', async () => {
      mockNeedsPasskeyEnrollment.mockReturnValue(true);
      const transition = createMockTransition('projects');

      const result = await profileValidityHook.callback(transition);

      expect(mockTarget).toHaveBeenCalledWith('profile-passkeys-required');
      expect(result).toBeDefined();
    });

    it('does not run the profile validity check when a passkey is owed', async () => {
      // Staff and support are "always valid" for profile completeness, so the
      // passkey check has to come first or it would never be reached.
      mockNeedsPasskeyEnrollment.mockReturnValue(true);

      await profileValidityHook.callback(createMockTransition('projects'));

      expect(mockIsCurrentUserValid).not.toHaveBeenCalled();
    });

    it('lets the interstitial itself through', async () => {
      // Otherwise the hook redirects to the page the user is already on.
      mockNeedsPasskeyEnrollment.mockReturnValue(true);

      const result = await profileValidityHook.callback(
        createMockTransition('profile-passkeys-required'),
      );

      expect(result).toBeUndefined();
      expect(mockNeedsPasskeyEnrollment).not.toHaveBeenCalled();
    });

    it('does not interfere when no passkey is owed', async () => {
      mockNeedsPasskeyEnrollment.mockReturnValue(false);
      mockIsCurrentUserValid.mockReturnValue(true);

      const result = await profileValidityHook.callback(
        createMockTransition('projects'),
      );

      expect(result).toBeUndefined();
      expect(mockIsCurrentUserValid).toHaveBeenCalled();
    });
  });

  describe('group invitation token preservation', () => {
    it('should preserve group invitation token before redirect', async () => {
      mockIsCurrentUserValid.mockReturnValue(false);
      mockTarget.mockReturnValue('redirect');
      const transition = createMockTransition('user-group-invitation', {
        token: 'my-token-123',
      });

      await profileValidityHook.callback(transition);

      expect(mockGroupInvitationTokenSet).toHaveBeenCalledWith('my-token-123');
      expect(mockTarget).toHaveBeenCalledWith('profile-manage');
    });

    it('should not set token when token param is missing', async () => {
      mockIsCurrentUserValid.mockReturnValue(false);
      mockTarget.mockReturnValue('redirect');
      const transition = createMockTransition('user-group-invitation', {});

      await profileValidityHook.callback(transition);

      expect(mockGroupInvitationTokenSet).not.toHaveBeenCalled();
    });
  });

  describe('hook only fires for authenticated users', () => {
    it('should match when user is authenticated', () => {
      mockIsAuthenticated.mockReturnValue(true);
      expect(profileValidityHook.criteria.to()).toBe(true);
    });

    it('should not match when user is not authenticated', () => {
      mockIsAuthenticated.mockReturnValue(false);
      expect(profileValidityHook.criteria.to()).toBe(false);
    });
  });
});

describe('Redirect persistence on success', () => {
  const findRedirectHook = () =>
    onSuccessHandlers.find((h) => {
      mockRedirectStorageSet.mockClear();
      h.callback({
        ...createMockTransition('project.details'),
        to: () => ({ name: 'project.details', data: { auth: true } }),
      });
      return mockRedirectStorageSet.mock.calls.length > 0;
    });

  beforeEach(() => {
    vi.clearAllMocks();
    onBeforeHandlers.length = 0;
    onStartHandlers.length = 0;
    onSuccessHandlers.length = 0;
    onErrorHandlers.length = 0;
    attachTransitions();
  });

  it('remembers a regular authenticated page', () => {
    const hook = findRedirectHook();
    expect(hook).toBeTruthy();
    mockRedirectStorageSet.mockClear();

    hook.callback({
      ...createMockTransition('project.details', { uuid: '1' }),
      to: () => ({ name: 'project.details', data: { auth: true } }),
    });

    expect(mockRedirectStorageSet).toHaveBeenCalledWith({
      toState: 'project.details',
      toParams: { uuid: '1' },
    });
  });

  it("forgets a micro-app's stale request once on a page of the portal", () => {
    const hook = findRedirectHook();
    window.sessionStorage.setItem(
      'waldur/auth/next',
      `${window.location.origin}/ai-inference/`,
    );

    hook.callback({
      ...createMockTransition('project.details', { uuid: '1' }),
      to: () => ({ name: 'project.details', data: { auth: true } }),
    });

    expect(window.sessionStorage.getItem('waldur/auth/next')).toBeNull();
  });

  it.each(['profile-manage', 'profile-passkeys-required'])(
    'never remembers the gate page %s as a login destination',
    (gate) => {
      const hook = findRedirectHook();
      mockRedirectStorageSet.mockClear();
      const page = `${window.location.origin}/ai-inference/`;
      window.sessionStorage.setItem('waldur/auth/next', page);

      hook.callback({
        ...createMockTransition(gate),
        to: () => ({ name: gate, data: { auth: true } }),
      });

      expect(mockRedirectStorageSet).not.toHaveBeenCalled();
      // A micro-app's request waiting behind the gate is kept.
      expect(window.sessionStorage.getItem('waldur/auth/next')).toBe(page);
      window.sessionStorage.clear();
    },
  );
});

describe('Matomo page views', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onBeforeHandlers.length = 0;
    onStartHandlers.length = 0;
    onSuccessHandlers.length = 0;
    onErrorHandlers.length = 0;
    attachTransitions();
  });

  it('tracks the page title without the unread chat count', () => {
    setDocumentTitle('Waldur | Projects');
    setDocumentTitleUnread(3);
    const hook = onSuccessHandlers.find((h) => {
      mockTrackPageView.mockClear();
      h.callback(createMockTransition('project.details'));
      return mockTrackPageView.mock.calls.length > 0;
    });
    expect(hook).toBeTruthy();
    expect(mockTrackPageView).toHaveBeenCalledWith({
      documentTitle: 'Waldur | Projects',
    });
  });
});

describe('Transition error fallback', () => {
  let errorHook: any;

  // UI-Router defines onError with LOG_REJECTED_RESULT, so a TargetState
  // returned from the hook is discarded and never navigates. The hook has to
  // call go() itself; these assertions are on go() for that reason.
  const erred = (
    detail: any = {},
    type = RejectType.ERROR,
    state = 'some-state',
  ) => ({
    ...createMockTransition(state),
    error: () => ({ type, detail }),
  });

  beforeEach(() => {
    vi.clearAllMocks();
    onBeforeHandlers.length = 0;
    onStartHandlers.length = 0;
    onSuccessHandlers.length = 0;
    onErrorHandlers.length = 0;

    attachTransitions();

    expect(onErrorHandlers).toHaveLength(1);
    errorHook = onErrorHandlers[0];
  });

  it('shows the 404 page without rewriting the address bar', () => {
    errorHook.callback(erred());

    expect(mockGo).toHaveBeenCalledWith('errorPage.notFound', undefined, {
      location: false,
    });
  });

  // The error states keep the address that failed, so a refresh retries it
  // rather than landing on '/'; profile-manage is a page with its own url.
  it.each([
    [403, 'errorPage.noPermission', { location: false }],
    [404, 'errorPage.notFound', { location: false }],
    [428, 'profile-manage', undefined],
    [500, 'errorPage.serverError', { location: false }],
    [503, 'errorPage.serviceNotAvailable', { location: false }],
  ])('sends %i to %s', (status, expected, options) => {
    errorHook.callback(erred({ status }));

    expect(mockGo).toHaveBeenCalledWith(expected, undefined, options);
  });

  it('saves the destination and sends 401 to login', () => {
    window.sessionStorage.setItem(
      'waldur/auth/next',
      `${window.location.origin}/ai-inference/`,
    );

    errorHook.callback(erred({ status: 401 }));

    expect(window.sessionStorage.getItem('waldur/auth/next')).toBeNull();
    expect(mockRedirectStorageSet).toHaveBeenCalledWith({
      toState: 'some-state',
      toParams: expect.any(Function),
    });
    expect(mockGo).toHaveBeenCalledWith('login', undefined, undefined);
  });

  it('keeps the micro-app return on a 401 behind a gate page', () => {
    const next = `${window.location.origin}/ai-inference/`;
    window.sessionStorage.setItem('waldur/auth/next', next);

    errorHook.callback(
      erred({ status: 401 }, RejectType.ERROR, 'profile-passkeys-required'),
    );

    expect(window.sessionStorage.getItem('waldur/auth/next')).toBe(next);
    expect(mockGo).toHaveBeenCalledWith('login', undefined, undefined);
    window.sessionStorage.removeItem('waldur/auth/next');
  });

  // A transition also "fails" when the user clicks a second link while the
  // first is still resolving. Redirecting then would cancel the navigation
  // they actually asked for.
  it.each([
    ['superseded', RejectType.SUPERSEDED],
    ['aborted', RejectType.ABORTED],
    ['ignored', RejectType.IGNORED],
  ])('leaves a %s transition alone', (_name, type) => {
    errorHook.callback(erred({}, type));

    expect(mockGo).not.toHaveBeenCalled();
  });
});

describe('Service provider manager-only redirect', () => {
  let redirectHook: any;

  const providerManager = {
    is_staff: false,
    is_support: false,
    permissions: [
      {
        scope_type: 'service_provider',
        scope_uuid: 'provider',
        customer_uuid: 'provider_org',
        role_name: 'CUSTOMER.MANAGER',
      },
    ],
  };

  const enterOrganization = () =>
    redirectHook.callback(
      createMockTransition('organization.dashboard', { uuid: 'provider_org' }),
    );

  beforeEach(() => {
    vi.clearAllMocks();
    onBeforeHandlers.length = 0;
    onStartHandlers.length = 0;
    onSuccessHandlers.length = 0;
    onErrorHandlers.length = 0;

    mockIsAuthenticated.mockReturnValue(true);
    mockGetCurrentUser.mockResolvedValue(providerManager);
    mockGetState.mockReturnValue({ workspace: {} });
    mockTarget.mockImplementation((...args) => ({ target: args }));

    attachTransitions();

    // Registered right after the profile validity hook, the second onBefore
    // with a `to` criteria function.
    redirectHook = onBeforeHandlers.filter(
      (h) => typeof h.criteria.to === 'function',
    )[1];
    expect(redirectHook).toBeTruthy();
  });

  it('matches states inside the organization workspace', () => {
    expect(
      redirectHook.criteria.to({
        self: { name: 'organization.dashboard', parent: 'organization' },
      }),
    ).toBeTruthy();
  });

  it('sends a manager-only user to the provider dashboard', async () => {
    mockGetCustomer.mockResolvedValue({
      is_service_provider_manager_only: true,
    });

    const result = await enterOrganization();

    expect(mockGetCustomer).toHaveBeenCalledWith('provider_org', [
      'is_service_provider_manager_only',
    ]);
    expect(mockTarget).toHaveBeenCalledWith('marketplace-provider-dashboard', {
      uuid: 'provider_org',
    });
    expect(result).toBeTruthy();
  });

  it('lets a user with another role in the organization through', async () => {
    mockGetCustomer.mockResolvedValue({
      is_service_provider_manager_only: false,
    });

    expect(await enterOrganization()).toBeUndefined();
    expect(mockTarget).not.toHaveBeenCalled();
  });

  it('reads the flag from the loaded organization without a request', async () => {
    mockGetState.mockReturnValue({
      workspace: {
        customer: {
          uuid: 'provider_org',
          is_service_provider_manager_only: false,
        },
      },
    });

    expect(await enterOrganization()).toBeUndefined();
    expect(mockGetCustomer).not.toHaveBeenCalled();
  });

  it('asks Mastermind when the loaded organization is a different one', async () => {
    mockGetState.mockReturnValue({
      workspace: { customer: { uuid: 'another_org' } },
    });
    mockGetCustomer.mockResolvedValue({
      is_service_provider_manager_only: true,
    });

    await enterOrganization();

    expect(mockGetCustomer).toHaveBeenCalledTimes(1);
    expect(mockTarget).toHaveBeenCalledWith('marketplace-provider-dashboard', {
      uuid: 'provider_org',
    });
  });

  it('leaves the route to its own resolve when the lookup fails', async () => {
    mockGetCustomer.mockRejectedValue({ status: 500 });

    expect(await enterOrganization()).toBeUndefined();
    expect(mockTarget).not.toHaveBeenCalled();
  });

  it('makes no request for a user without a service provider role', async () => {
    mockGetCurrentUser.mockResolvedValue({
      is_staff: false,
      is_support: false,
      permissions: [
        {
          scope_type: 'customer',
          scope_uuid: 'provider_org',
          customer_uuid: 'provider_org',
          role_name: 'CUSTOMER.OWNER',
        },
      ],
    });

    expect(await enterOrganization()).toBeUndefined();
    expect(mockGetCustomer).not.toHaveBeenCalled();
  });

  it('makes no request for staff', async () => {
    mockGetCurrentUser.mockResolvedValue({
      ...providerManager,
      is_staff: true,
    });

    expect(await enterOrganization()).toBeUndefined();
    expect(mockGetCustomer).not.toHaveBeenCalled();
  });

  it('does nothing for an anonymous visitor', async () => {
    mockIsAuthenticated.mockReturnValue(false);

    expect(await enterOrganization()).toBeUndefined();
    expect(mockGetCurrentUser).not.toHaveBeenCalled();
  });
});

describe('Permission guard redirect', () => {
  const denied = () => false;
  const allowed = () => true;

  let guardHook: any;

  const findGuardHook = () =>
    onStartHandlers.find(
      (h) =>
        typeof h.criteria?.to === 'function' &&
        h.criteria.to({
          name: 'probe',
          data: { permissions: [denied] },
        }) === true,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    onBeforeHandlers.length = 0;
    onStartHandlers.length = 0;
    onSuccessHandlers.length = 0;
    onErrorHandlers.length = 0;

    attachTransitions();
    guardHook = findGuardHook();
    expect(guardHook).toBeTruthy();
  });

  it('does not match a state whose permissions are satisfied', () => {
    expect(
      guardHook.criteria.to({
        name: 'support',
        data: { permissions: [allowed] },
      }),
    ).toBeFalsy();
  });

  it('keeps the denied address instead of rewriting it', () => {
    /**
     * The error states have no url of their own. Without `location: false` the
     * address bar is rewritten to '/', the url router re-matches that against
     * the `*path` catch-all, and the access-denied page this guard just chose
     * is replaced by the generic 404 — so a refusal read as a broken link.
     */
    guardHook.callback(createMockTransition('support-list'));

    expect(mockTarget).toHaveBeenCalledWith(
      'errorPage.noPermission',
      undefined,
      { location: false },
    );
  });

  it('honours an explicit fallback state', () => {
    guardHook.callback({
      ...createMockTransition('support-list'),
      options: () => ({ custom: { fallbackState: 'profile-manage' } }),
    });

    expect(mockTarget).toHaveBeenCalledWith('profile-manage', undefined, {
      location: false,
    });
  });
});

describe('Deep-link resolve await', () => {
  let resolveHook: any;

  // The path UI-Router builds for /organizations/<uuid>/billing/. The resolve
  // that loads the organization sits on the `organization` ancestor, and the
  // leaf is named with dot notation, so its declaration carries no `parent`
  // to climb — the shape that used to slip through (#301).
  const organizationBillingPath = [
    { state: { name: 'layout' }, resolvables: [] },
    {
      state: { name: 'organization' },
      resolvables: [{ token: 'fetchCustomer' }],
    },
    { state: { name: 'organization-billing' }, resolvables: [] },
    { state: { name: 'organization-billing.billing' }, resolvables: [] },
  ];

  const projectIssuesPath = [
    { state: { name: 'layout' }, resolvables: [] },
    { state: { name: 'project' }, resolvables: [{ token: 'project' }] },
    { state: { name: 'project.issues' }, resolvables: [] },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    onBeforeHandlers.length = 0;
    onStartHandlers.length = 0;
    onSuccessHandlers.length = 0;
    onErrorHandlers.length = 0;

    attachTransitions();

    // The only onBefore registered without a `to` criteria.
    resolveHook = onBeforeHandlers.find((h) => !h.criteria.to);
    expect(resolveHook).toBeTruthy();
  });

  it('waits for an ancestor resolve when the state is named with dot notation', async () => {
    await resolveHook.callback(
      createMockTransition(
        'organization-billing.billing',
        { uuid: 'org' },
        organizationBillingPath,
      ),
    );

    expect(mockGetAsync).toHaveBeenCalledWith('fetchCustomer');
  });

  it('waits for the project resolve the same way', async () => {
    await resolveHook.callback(
      createMockTransition('project.issues', { uuid: 'p' }, projectIssuesPath),
    );

    expect(mockGetAsync).toHaveBeenCalledWith('project');
  });

  it('awaits nothing when the path carries no workspace resolve', async () => {
    await resolveHook.callback(
      createMockTransition('profile.details', {}, [
        { state: { name: 'layout' }, resolvables: [] },
        { state: { name: 'profile' }, resolvables: [{ token: 'something' }] },
      ]),
    );

    expect(mockGetAsync).not.toHaveBeenCalled();
  });
});

describe('Login guard for an anonymous visitor', () => {
  const findLoginGuard = () =>
    onStartHandlers.find(
      (h) =>
        typeof h.criteria.to === 'function' &&
        h.criteria.to({ data: { auth: true } }),
    );

  beforeEach(() => {
    vi.clearAllMocks();
    onBeforeHandlers.length = 0;
    onStartHandlers.length = 0;
    onSuccessHandlers.length = 0;
    onErrorHandlers.length = 0;
    mockIsAuthenticated.mockReturnValue(false);
    vi.mocked(isFeatureVisible).mockReturnValue(true);
    attachTransitions();
  });

  afterEach(() => {
    vi.mocked(isFeatureVisible).mockReturnValue(false);
  });

  it('sends a visitor to the catalogue on a catalogue-only portal', () => {
    findLoginGuard().callback(createMockTransition('dashboard'));

    expect(mockTarget).toHaveBeenCalledWith('public.marketplace-landing');
  });

  it('keeps a page flagged keepThroughLogin through the login on a catalogue-only portal', () => {
    const params = { client_id: 'abc', state: 'xyz' };
    findLoginGuard().callback(
      createMockTransition('oauth-consent', params, [], {
        auth: true,
        keepThroughLogin: true,
      }),
    );

    expect(mockTarget).toHaveBeenCalledWith(
      'login',
      { toState: 'oauth-consent', toParams: params },
      { location: 'replace' },
    );
  });

  it('goes by the flag, not by the page name', () => {
    findLoginGuard().callback(createMockTransition('oauth-consent'));

    expect(mockTarget).toHaveBeenCalledWith('public.marketplace-landing');
  });
});

describe('Sign-in page opened with a session stored', () => {
  const open = (name = 'login', from = '') =>
    onStartHandlers
      .find(
        (h) =>
          typeof h.criteria.to === 'function' &&
          h.criteria.to({ data: { anonymous: true } }),
      )
      .callback({
        ...createMockTransition(name),
        from: () => ({ name: from }),
      });

  beforeEach(() => {
    vi.clearAllMocks();
    onBeforeHandlers.length = 0;
    onStartHandlers.length = 0;
    onSuccessHandlers.length = 0;
    onErrorHandlers.length = 0;
    mockIsAuthenticated.mockReturnValue(true);
    mockGetCurrentUser.mockResolvedValue({ uuid: 'u' });
    mockIsCurrentUserValid.mockReturnValue(true);
    mockNeedsPasskeyEnrollment.mockReturnValue(false);
    mockAcceptReturn.mockReturnValue(true);
    mockReturnWithSession.mockReturnValue(true);
    attachTransitions();
  });

  it('leaves for the page a micro-app asked to return to', async () => {
    expect(await open()).toBe(false);
    expect(mockReturnWithSession).toHaveBeenCalled();
    expect(mockTarget).not.toHaveBeenCalled();
  });

  it('goes to the landing page when no page was asked for', async () => {
    mockAcceptReturn.mockReturnValue(false);
    await open();
    expect(mockTarget).toHaveBeenCalledWith('profile.details');
    expect(mockGetCurrentUser).not.toHaveBeenCalled();
  });

  it.each([
    ['another anonymous page', 'home.login_failed', ''],
    ['a move within the portal', 'login', 'dashboard'],
  ])('does not read the address on %s', async (_, name, from) => {
    await open(name, from);
    expect(mockAcceptReturn).not.toHaveBeenCalled();
    expect(mockTarget).toHaveBeenCalledWith('profile.details');
  });

  it('goes on to the sign-in form when the session is dead', async () => {
    mockGetCurrentUser.mockImplementation(() => {
      mockIsAuthenticated.mockReturnValue(false);
      return Promise.reject(new Error('401'));
    });
    // Not false: aborting would leave a blank page.
    expect(await open()).toBeUndefined();
    expect(mockReturnWithSession).not.toHaveBeenCalled();
    expect(mockTarget).not.toHaveBeenCalled();
  });

  it('goes to the landing page when the session cannot be checked', async () => {
    mockGetCurrentUser.mockRejectedValue(new Error('503'));
    await open();
    expect(mockReturnWithSession).not.toHaveBeenCalled();
    expect(mockTarget).toHaveBeenCalledWith('profile.details');
  });

  it.each([
    ['passkey enrolment', true, true, 'profile-passkeys-required'],
    ['an incomplete profile', false, false, 'profile-manage'],
  ])('sends the user through %s first', async (_, passkey, valid, gate) => {
    mockNeedsPasskeyEnrollment.mockReturnValue(passkey);
    mockIsCurrentUserValid.mockReturnValue(valid);
    await open();
    expect(mockReturnWithSession).not.toHaveBeenCalled();
    expect(mockTarget).toHaveBeenCalledWith(gate, {});
  });
});

describe('attachTransitions', () => {
  beforeEach(() => {
    onBeforeHandlers.length = 0;
    onStartHandlers.length = 0;
    onSuccessHandlers.length = 0;
    onErrorHandlers.length = 0;
  });

  it('keeps a single set of hooks when the bootstrap runs again', () => {
    attachTransitions();
    const counts = [
      onBeforeHandlers.length,
      onStartHandlers.length,
      onSuccessHandlers.length,
      onErrorHandlers.length,
    ];
    expect(counts.every((count) => count > 0)).toBe(true);

    attachTransitions();
    attachTransitions();

    expect([
      onBeforeHandlers.length,
      onStartHandlers.length,
      onSuccessHandlers.length,
      onErrorHandlers.length,
    ]).toEqual(counts);
  });
});
