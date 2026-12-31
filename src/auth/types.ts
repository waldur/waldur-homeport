import {
  IdentityProvider,
  OfferingVisibilityModeEnum,
  ServiceAccessModeEnum,
  MatrixExternalLoginMethodEnum,
  AiAssistantEnabledRolesEnum,
  SupportBackendTypeEnum,
} from 'waldur-js-client';

interface SAML2AuthConfiguration {
  ENABLE_SINGLE_LOGOUT: boolean;
  ALLOW_TO_SELECT_IDENTITY_PROVIDER: boolean;
  IDENTITY_PROVIDER_URL: string;
  IDENTITY_PROVIDER_LABEL: string;
  DISCOVERY_SERVICE_URL: string;
  DISCOVERY_SERVICE_LABEL: string;
}

interface SocialAuthConfiguration {
  REMOTE_EDUTEAMS_ENABLED: boolean;
  ENABLE_EDUTEAMS_SYNC: boolean;
}

interface ValimoAuthConfiguration {
  LABEL: string;
  MOBILE_PREFIX: string;
}

interface LoginPageStat {
  value: string;
  label: string;
}

interface LoginPageCarouselSlide {
  title: string;
  subtitle: string;
}

interface LoginPageNewsItem {
  date: string;
  title: string;
  description: string;
  tag: string;
}

type OfferingVisibilityMode = OfferingVisibilityModeEnum;

/** How a user reaches services. Navigation only; the API serves the same data. */
export type ServiceAccessMode = ServiceAccessModeEnum;

export type MatrixExternalLoginMethod = MatrixExternalLoginMethodEnum;

interface CoreConfiguration {
  /** Shown on the login-failed page for the `oidc_blocked` code. */
  OIDC_BLOCKED_LOGIN_RESPONSE_MESSAGE?: string;
  /** Shown on the login-failed page for the `oidc_uninvited` code. */
  OIDC_BLOCK_CREATION_OF_UNINVITED_USERS_RESPONSE_MESSAGE?: string;
  INVITATION_USE_WEBHOOKS: boolean;
  /** Staff and support accounts must hold a passkey and have satisfied it. */
  PASSKEY_ENFORCED_FOR_STAFF?: boolean;
  DEFAULT_IDP: Pick<IdentityProvider, 'provider' | 'auth_url' | 'client_id'>;
  LOGIN_PAGE_LAYOUT: string;
  LOGIN_PAGE_VIDEO_URL: string;
  LOGIN_PAGE_STATS: LoginPageStat[];
  LOGIN_PAGE_CAROUSEL_SLIDES: LoginPageCarouselSlide[];
  LOGIN_PAGE_NEWS: LoginPageNewsItem[];
  ANONYMOUS_USER_CAN_VIEW_OFFERINGS: boolean;
  SHOW_OFFERING_COVER_IMAGE?: boolean;
  RESTRICTED_OFFERING_VISIBILITY_MODE?: OfferingVisibilityMode;
  SERVICE_ACCESS_MODE?: ServiceAccessMode;
  /** Reviewer settings: the UI hides what they turn off. */
  REVIEWER_PROFILES_ENABLED?: boolean;
  REVIEWER_PUBLICATION_REQUIRES_APPROVAL?: boolean;
  COI_DETECTION_ENABLED?: boolean;
  COI_DISCLOSURE_REQUIRED?: boolean;
  AUTOMATED_MATCHING_ENABLED?: boolean;
  MATOMO_URL_BASE: string;
  MATOMO_SITE_ID: number;
  MASTERMIND_URL: string;
  ONBOARDING_VALIDATION_METHODS: string[];
  BRAND_COLOR: string;
  HERO_LINK_URL: string;
  HERO_LINK_LABEL: string;
  HERO_IMAGE: string;
  MARKETPLACE_HERO_IMAGE?: string;
  LOGIN_LOGO: string;
  LOGIN_LOGO_DARK?: string;
  POWERED_BY_LOGO: string;
  SIDEBAR_LOGO: string;
  SIDEBAR_LOGO_MOBILE: string;
  SIDEBAR_LOGO_DARK: string;
  OFFERING_LOGO_PLACEHOLDER?: string;
  SIDEBAR_STYLE: string;
  FONT_FAMILY: string;
  HOMEPORT_SENTRY_DSN: string;
  HOMEPORT_SENTRY_ENVIRONMENT: string;
  HOMEPORT_SENTRY_TRACES_SAMPLE_RATE: number;
  HOMEPORT_URL: string;
  INVITATION_CIVIL_NUMBER_LABEL: string;
  SHORT_PAGE_TITLE: string;
  FULL_PAGE_TITLE: string;
  USER_MANDATORY_FIELDS: string[];
  DOCS_URL: string;
  SUPPORT_PORTAL_URL: string;
  AUTHENTICATION_METHODS: string[];
  INVITATIONS_ENABLED: boolean;
  VALIDATE_INVITATION_EMAIL: boolean;
  ONLY_STAFF_MANAGES_SERVICES: boolean;
  PROTECT_USER_DETAILS_FOR_REGISTRATION_METHODS: string[];
  SITE_DESCRIPTION: string;
  SITE_PHONE: string;
  SITE_EMAIL: string;
  SITE_NAME: string;
  MARKETPLACE_LANDING_PAGE: string;
  MARKETPLACE_LAYOUT_MODE: string;
  MARKETPLACE_CARD_STYLE: string;
  TRANSLATION_DOMAIN: string;
  ORGANIZATION_SUBNETS_VISIBLE: boolean;
  CURRENCY_NAME: string;
  FAVICON: string;
  COMMON_FOOTER_HTML: string;
  COMMON_FOOTER_TEXT: string;
  OECD_FOS_2007_CODE_MANDATORY: boolean;
  LANGUAGE_CHOICES: string[];
  DISABLE_DARK_THEME: boolean;
  /** True only when the backend runs with DEBUG and the web shell switched on. */
  WEB_SHELL_ENABLED?: boolean;
  /** True when the deployment lets staff load demo presets from the portal. */
  DEMO_PRESETS_ENABLED?: boolean;
  USER_TABLE_COLUMNS: string;
  FREEIPA_USERNAME_PREFIX?: string;
  FREEIPA_ENABLED?: boolean;
  AFFILIATES_ENABLED?: boolean;
  VAT_TAXATION_ENABLED?: boolean;
  SEND_INVOICES_ON_FINALIZATION?: boolean;
  PAT_ENABLED?: boolean;
  MCP_ENABLED?: boolean;
  /** Whitespace-separated public URLs of the MCP server; the first is shown to users. */
  MCP_RESOURCE_URLS?: string;
  API_TOKEN_MAX_LIFETIME_MINUTES?: number;
  KEYCLOAK_ICON: string;
  RANCHER_USERNAME_INPUT_LABEL: string;
  DISCLAIMER_AREA_TEXT: string;
  DISCLAIMER_AREA_LOGO: string;
  ABOUT_US_PAGE_ENABLED?: boolean;
  ABOUT_US_PAGE_CONTENT?: string;
  ENFORCE_USER_CONSENT_FOR_OFFERINGS: boolean;
  ENABLE_PROJECT_KIND_COURSE: boolean;
  ENABLE_ORDER_START_DATE: boolean;
  ONLY_ONE_PROJECT_MANAGER?: boolean;
  INVITATION_DISABLE_MULTIPLE_ROLES?: boolean;
  /** The optional fields an invitation may carry; missing on a backend that
   * does not publish the setting yet. */
  INVITATION_ALLOWED_FIELDS?: string[];
  PROJECT_END_DATE_MANDATORY?: boolean;
  AFFILIATION_REQUIRED_AT_PROJECT_CREATION?: boolean;
  PROJECT_NAME_REGEX?: string;
  PROJECT_NAME_REGEX_ERROR_MESSAGE?: string;
  ALLOW_SERVICE_PROVIDER_OFFERING_MANAGEMENT?: boolean;
  ENFORCE_OFFERING_USER_PROFILE_COMPLETENESS?: boolean;
  ENABLE_MARKDOWN_IMAGE_UPLOAD?: boolean;
  MARKDOWN_IMAGE_MAX_SIZE_MB?: number;
  OIDC_ACCESS_TOKEN_ENABLED: boolean;
  USER_ACTIONS_ENABLED: boolean;
  ENABLED_USER_PROFILE_ATTRIBUTES: string[];
  MANDATORY_USER_ATTRIBUTES?: string[];
  ENFORCE_MANDATORY_USER_ATTRIBUTES?: boolean;
  SSH_KEY_ALLOWED_TYPES: string[];
  SSH_KEY_MIN_RSA_KEY_SIZE: number;
  ENABLED_REPORTING_SCREENS: string[];
  AI_ASSISTANT_NAME: string;
  AI_ASSISTANT_ENABLED: boolean;
  AI_ASSISTANT_ENABLED_ROLES: AiAssistantEnabledRolesEnum;
  DOCS_SEARCH_ENABLED?: boolean;
  MATRIX_ENABLED: boolean;
  MATRIX_CHAT_NOTIFICATIONS_ENABLED?: boolean;
  MATRIX_EXTERNAL_LOGIN_METHOD?: MatrixExternalLoginMethod;
  PUSH_NOTIFICATIONS_ENABLED?: boolean;
  SRAM_INTEGRATION_ENABLED?: boolean;
}

interface OpenStackConfiguration {
  TENANT_CREDENTIALS_VISIBLE: boolean;
  ALLOW_CUSTOMER_USERS_OPENSTACK_CONSOLE_ACCESS: boolean;
  REQUIRE_AVAILABILITY_ZONE: boolean;
}

interface RancherConfiguration {
  SYSTEM_VOLUME_MIN_SIZE: number;
  READ_ONLY_MODE: boolean;
  DISABLE_AUTOMANAGEMENT_OF_USERS: boolean;
  DISABLE_SSH_KEY_INJECTION: boolean;
  DISABLE_DATA_VOLUME_CREATION: boolean;
}

interface VMWareConfiguration {
  BASIC_MODE: boolean;
}

interface SupportConfiguration {
  ENABLED: boolean;
  DISPLAY_REQUEST_TYPE: boolean;
  ACTIVE_BACKEND_TYPE: SupportBackendTypeEnum;
  PROVIDER_ROUTING_ENABLED: boolean;
}

interface OpenPortalConfiguration {
  ENABLED: boolean;
}

interface InvoicesConfiguration {
  SEND_CUSTOMER_INVOICES: boolean;
}

export interface PluginConfiguration {
  WALDUR_SUPPORT: Partial<SupportConfiguration>;
  WALDUR_AUTH_SAML2: Partial<SAML2AuthConfiguration>;
  WALDUR_AUTH_SOCIAL: Partial<SocialAuthConfiguration>;
  WALDUR_AUTH_VALIMO: Partial<ValimoAuthConfiguration>;
  WALDUR_CORE: CoreConfiguration;
  WALDUR_INVOICES?: Partial<InvoicesConfiguration>;
  WALDUR_OPENSTACK: Partial<OpenStackConfiguration>;
  WALDUR_OPENPORTAL: Partial<OpenPortalConfiguration>;
  WALDUR_RANCHER: RancherConfiguration;
  WALDUR_VMWARE: Partial<VMWareConfiguration>;
}
