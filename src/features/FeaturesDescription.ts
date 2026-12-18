// WARNING: This file is auto-generated from src/waldur_core/core/management/commands/print_features_description.py
// Do not edit it manually. All manual changes would be overridden.
import { FeatureSection } from '@/features/types';
import { translate } from '@/i18n';

export const FeaturesDescription: FeatureSection[] = [
  {
    key: 'customer',
    description: translate('Organization workspace'),
    items: [
      {
        key: 'payments_for_staff_only',
        description: translate('Make payments menu visible for staff users only.'),
      },
      {
        key: 'show_banking_data',
        description: translate('Display banking related data under customer profile.'),
      },
      {
        key: 'show_domain',
        description: translate('Allows to hide domain field in organization detail.'),
      },
      {
        key: 'show_invoices_with_vat',
        description: translate('Show costs and prices with VAT included and present monthly invoices instead of accounting records. When off, costs are shown without VAT.'),
      },
      {
        key: 'show_onboarding',
        description: translate('Enable onboarding functionality.'),
      },
      {
        key: 'show_openportal_remote_projects',
        description: translate('Show the Remote Projects pages of a portal that sends projects to other portals over OpenPortal. Needs the OpenPortal plugin to be enabled.'),
      },
      {
        key: 'show_organisation_reporting',
        description: translate('Show the Reporting menu with organization-scoped reports to users with the CUSTOMER.VIEW_REPORTING permission on the organization.'),
      },
      {
        key: 'show_permission_reviews',
        description: translate('Allows to show permission reviews tab and popups for organizations.'),
      },
      {
        key: 'show_project_digest',
        description: translate('Enable display of project digest configuration in organization settings.'),
      },
    ],
  },
  {
    key: 'dashboard',
    description: translate('Project and organization dashboards'),
    items: [
      {
        key: 'spend_forecast',
        description: translate('Show credit burn-down with a projected exhaustion date on the project dashboard.'),
      },
      {
        key: 'usage_include_terminated',
        description: translate('Let usage charts include terminated resources: an organization dashboard switch, and a removed project\'s own usage. While off, the usage endpoints ignore include_terminated.'),
      },
      {
        key: 'usage_limit_horizon',
        description: translate('Show a saturation bar per offering component against a timeline, with the current date and the next limit reset marked.'),
      },
      {
        key: 'usage_per_offering_bars',
        description: translate('Show usage against the remaining cap as one stacked bar per offering.'),
      },
      {
        key: 'usage_period_over_period',
        description: translate('Show usage for the current period overlaid on the previous one, per offering component.'),
      },
      {
        key: 'usage_treemap',
        description: translate('Show usage as a treemap of offering, billing type and component.'),
      },
    ],
  },
  {
    key: 'deployment',
    description: translate('Waldur deployment settings'),
    items: [
      {
        key: 'enable_cookie_notice',
        description: translate('Enable cookie notice in marketplace.'),
      },
      {
        key: 'enable_disclaimer_area',
        description: translate('Enable disclaimer area below the footer.'),
      },
      {
        key: 'send_metrics',
        description: translate('Send telemetry metrics.'),
      },
    ],
  },
  {
    key: 'infosystem',
    description: translate('Infosystems: systems made of resources, priced and analyzed together'),
    items: [
      {
        key: 'cost_estimation',
        description: translate('Estimate what a change to an infosystem costs, and suggest priced changes. Off while the portal conceals prices.'),
      },
      {
        key: 'disaster_recovery',
        description: translate('Plan copies of the resources of an infosystem at other sites.'),
      },
      {
        key: 'enabled',
        description: translate('Show infosystems, their components and the resources bound to them, and enable their API. Each module below also needs this. Experimental.'),
      },
      {
        key: 'resilience',
        description: translate('Analyze the resilience of an infosystem: single points of failure, the sites it spans and the components with fewer or more resources than expected.'),
      },
    ],
  },
  {
    key: 'invitations',
    description: translate('Invitations management'),
    items: [
      {
        key: 'civil_number_required',
        description: translate('Make civil number field mandatory in invitation creation form.'),
      },
      {
        key: 'conceal_civil_number',
        description: translate('Conceal civil number in invitation creation dialog.'),
      },
      {
        key: 'show_course_accounts',
        description: translate('Show course accounts of the scopes.'),
      },
      {
        key: 'show_service_accounts',
        description: translate('Show service accounts of the scopes.'),
      },
    ],
  },
  {
    key: 'marketplace',
    description: translate('Marketplace offerings and resources'),
    items: [
      {
        key: 'allow_display_of_images_in_markdown',
        description: translate('Allow display of images in markdown format.'),
      },
      {
        key: 'call_only',
        description: translate('List calls that are run outside Waldur: each call links to an external URL where applications are made, and rounds, proposals and reviews are hidden.'),
      },
      {
        key: 'catalogue_only',
        description: translate('Run the marketplace as a catalog: offerings can be browsed but not ordered, order lists and pricing are hidden, and anonymous visitors land on the marketplace instead of the login page.'),
      },
      {
        key: 'conceal_audit_log_from_end_users',
        description: translate('Hide audit log tab from non-staff and non-support users.'),
      },
      {
        key: 'conceal_offering_pricing_tab_in_public_view',
        description: translate('Conceal offering pricing tab in the offering\'s public view.'),
      },
      {
        key: 'conceal_pending_consumer_orders',
        description: translate('Hide pending consumer orders section from the pending confirmations drawer.'),
      },
      {
        key: 'conceal_pending_provider_orders',
        description: translate('Hide pending provider orders section from the pending confirmations drawer.'),
      },
      {
        key: 'conceal_prices',
        description: translate('Do not render prices in order details.'),
      },
      {
        key: 'conceal_resource_metadata',
        description: translate('Conceal resource metadata from non-staff users in resource detail view.'),
      },
      {
        key: 'display_offering_partitions',
        description: translate('Enable display of offering partitions in UI.'),
      },
      {
        key: 'display_software_catalog',
        description: translate('Enable display of software catalog in UI.'),
      },
      {
        key: 'display_user_tos',
        description: translate('Enable display of user terms of service in UI.'),
      },
      {
        key: 'hide_marketplace_from_end_users',
        description: translate('Hide marketplace functionality from end users but allow staff access.'),
      },
      {
        key: 'hide_organization_information_from_project_members',
        description: translate('Hide organization information from project-level users. Organization owners, managers, and staff retain full access.'),
      },
      {
        key: 'import_resources',
        description: translate('Allow to import resources from service provider to project.'),
      },
      {
        key: 'lexis_links',
        description: translate('Enabled LEXIS link integrations for offerings.'),
      },
      {
        key: 'offering_data_quality',
        description: translate('Check the data of an offering for its provider: prices, units, billing types and site that make it bill other than intended.'),
      },
      {
        key: 'realtime_updates',
        description: translate('Enable push-driven UI updates over the event-consumer WebSocket (experimental). When disabled, the UI relies on polling and manual refresh as before. Requires RabbitMQ web-STOMP to be reachable at /rmqws-stomp on the API host.'),
      },
      {
        key: 'show_call_grant_reason',
        description: translate('In call and proposal teams, let whoever adds a member record why the role is granted, such as the expert\'s signed contract, and show it in the team list.'),
      },
      {
        key: 'show_call_management_functionality',
        description: translate('Show call management: the call-managing organization\'s workspace, providers\' requests for offerings, and proposal reports. Independent of SERVICE_ACCESS_MODE, which governs how applicants reach services.'),
      },
      {
        key: 'show_experimental_ui_components',
        description: translate('Enabled display of experimental or mocked components in marketplace.'),
      },
      {
        key: 'show_managed_projects',
        description: translate('Show the Managed projects and Project templates pages of a portal that receives projects from other portals over OpenPortal. Needs the OpenPortal plugin to be enabled.'),
      },
      {
        key: 'show_openstack_duplicate_offerings',
        description: translate('Show the staff diagnostics page listing tenants with duplicate per-tenant OpenStack offerings.'),
      },
      {
        key: 'show_posix_id_pools',
        description: translate('Render POSIX ID pool management UI for service providers.'),
      },
      {
        key: 'show_provider_accounts',
        description: translate('Render service provider account management UI: provider accounts, username conflicts, the shared GLAuth directory and provider account settings.'),
      },
      {
        key: 'show_resource_end_date',
        description: translate('Show resource end date as a non optional column in resources list.'),
      },
    ],
  },
  {
    key: 'openstack',
    description: translate('OpenStack resources provisioning'),
    items: [
      {
        key: 'hide_volume_type_selector',
        description: translate('Allow to hide OpenStack volume type selector when instance or volume is provisioned.'),
      },
      {
        key: 'show_migrations',
        description: translate('Show OpenStack tenant migrations action and tab'),
      },
    ],
  },
  {
    key: 'project',
    description: translate('Project workspace'),
    items: [
      {
        key: 'enforce_allowed_domains',
        description: translate('Enforce the rules of an OpenPortal award on local team changes. Despite its name, this flag gates both the award\'s membership and role lock and its allowed email domains: adding, removing or re-roling members and inviting users is refused if the award does not permit it.'),
      },
      {
        key: 'estimated_cost',
        description: translate('Render estimated cost column in projects list.'),
      },
      {
        key: 'mandatory_start_date',
        description: translate('Make the project start date mandatory.'),
      },
      {
        key: 'oecd_fos_2007_code',
        description: translate('Enable OECD code.'),
      },
      {
        key: 'science_domain',
        description: translate('Enable science domain/sub-domain selection for projects.'),
      },
      {
        key: 'show_credit_in_create_dialog',
        description: translate('Show credit field in project create dialog.'),
      },
      {
        key: 'show_custom_metrics',
        description: translate('Show custom metrics: the project Metrics tab and the offering metrics a provider adopts.'),
      },
      {
        key: 'show_description_in_create_dialog',
        description: translate('Show description field in project create dialog.'),
      },
      {
        key: 'show_end_date_in_create_dialog',
        description: translate('Show end date field in project create dialog.'),
      },
      {
        key: 'show_image_in_create_dialog',
        description: translate('Show image field in project create dialog.'),
      },
      {
        key: 'show_industry_flag',
        description: translate('Show industry flag.'),
      },
      {
        key: 'show_kind_in_create_dialog',
        description: translate('Show kind field in project create dialog.'),
      },
      {
        key: 'show_matrix_chat',
        description: translate('Render the project Matrix chat UI. Backend access is gated separately on the MATRIX_ENABLED setting.'),
      },
      {
        key: 'show_permission_reviews',
        description: translate('Allows to show permission reviews tab and popups for projects.'),
      },
      {
        key: 'show_start_date_in_create_dialog',
        description: translate('Show start date field in project create dialog.'),
      },
      {
        key: 'show_type_in_create_dialog',
        description: translate('Show type field in project create dialog.'),
      },
    ],
  },
  {
    key: 'rancher',
    description: translate('Rancher resources provisioning'),
    items: [
      {
        key: 'apps',
        description: translate('Render Rancher apps as a separate tab in resource details page.'),
      },
      {
        key: 'volume_mount_point',
        description: translate('Allow to select mount point for data volume when Rancher cluster is provisioned.'),
      },
    ],
  },
  {
    key: 'reseller',
    description: translate('Reseller integrations'),
    items: [
      {
        key: 'affiliates',
        description: translate('Show affiliate program menus and pages. Backend enforcement is controlled separately by the AFFILIATES_ENABLED setting.'),
      },
      {
        key: 'arrow',
        description: translate('Enable Arrow integration menu in administration.'),
      },
    ],
  },
  {
    key: 'sram',
    description: translate('SRAM integration'),
    items: [
      {
        key: 'integration',
        description: translate('Render the SRAM integration administration page and SRAM markers in team lists. Backend access is gated separately on the SRAM_INTEGRATION_ENABLED setting.'),
      },
    ],
  },
  {
    key: 'support',
    description: translate('Support workspace'),
    items: [
      {
        key: 'conceal_change_request',
        description: translate('Conceal "Change request" from a selection of issue types for non-staff/non-support users.'),
      },
      {
        key: 'enable_llm_assistant',
        description: translate('Enable AI Assistant'),
      },
      {
        key: 'pricelist',
        description: translate('Render marketplace plan components pricelist in support workspace.'),
      },
      {
        key: 'vm_type_overview',
        description: translate('Enable VM type overview in support workspace.'),
      },
    ],
  },
  {
    key: 'user',
    description: translate('User workspace'),
    items: [
      {
        key: 'conceal_api_token',
        description: translate('Hide API token management tab from non-staff and non-support users.'),
      },
      {
        key: 'conceal_permission_requests',
        description: translate('Hide permission requests tab from non-staff and non-support users.'),
      },
      {
        key: 'conceal_remote_accounts',
        description: translate('Hide remote accounts tab from non-staff and non-support users.'),
      },
      {
        key: 'disable_user_termination',
        description: translate('Disable user termination in user workspace.'),
      },
      {
        key: 'notifications',
        description: translate('Enable email and webhook notifications management in user workspace.'),
      },
      {
        key: 'pending_user_actions',
        description: translate('Show pending user actions.'),
      },
      {
        key: 'preferred_language',
        description: translate('Render preferred language column in users list.'),
      },
      {
        key: 'show_data_access',
        description: translate('Enable Data Access tab showing who can access user profile data.'),
      },
      {
        key: 'show_identity_bridge',
        description: translate('Show identity bridge information in user profiles and admin views.'),
      },
      {
        key: 'show_micro_apps',
        description: translate('List the deployment\'s micro-apps in the quick shortcuts menu, to the users each app is meant for.'),
      },
      {
        key: 'show_notification_inbox',
        description: translate('Show users the notifications sent to them: a tab in the profile, a bell in the top bar and a count on the dashboard.'),
      },
      {
        key: 'show_slug',
        description: translate('Enable display of slug field in user summary.'),
      },
      {
        key: 'show_username',
        description: translate('Enable display of username field in user tables.'),
      },
      {
        key: 'ssh_keys',
        description: translate('Enable SSH keys management in user workspace.'),
      },
    ],
  },
];

