// WARNING: This file is auto-generated from src/waldur_core/core/management/commands/print_permissions_description.py
// Do not edit it manually. All manual changes would be overridden.
import { translate } from '@/i18n';

export const PermissionOptions = [
  {
    label: translate('Call management'),
    options: [
      {
        label: translate('Approve and reject proposals'),
        value: 'CALL.APPROVE_AND_REJECT_PROPOSALS',
      },
      {
        label: translate('Close rounds'),
        value: 'CALL.CLOSE_ROUNDS',
      },
      {
        label: translate('Create call'),
        value: 'CALL.CREATE',
      },
      {
        label: translate('Create permission'),
        value: 'CALL.CREATE_PERMISSION',
      },
      {
        label: translate('Delete permission call'),
        value: 'CALL.DELETE_PERMISSION',
      },
      {
        label: translate('Delete permission proposal'),
        value: 'PROPOSAL.DELETE_PERMISSION',
      },
      {
        label: translate('Join the call\'s reviewer pool and review the proposals assigned'),
        value: 'PROPOSAL.REVIEW',
      },
      {
        label: translate('List call'),
        value: 'CALL.LIST',
      },
      {
        label: translate('List proposal'),
        value: 'PROPOSAL.LIST',
      },
      {
        label: translate('List round'),
        value: 'ROUND.LIST',
      },
      {
        label: translate('Manage proposal'),
        value: 'PROPOSAL.MANAGE',
      },
      {
        label: translate('Manage review'),
        value: 'PROPOSAL.MANAGE_REVIEW',
      },
      {
        label: translate('Sit on the call\'s panel: read its submitted proposals and evaluate them'),
        value: 'PROPOSAL.EVALUATE',
      },
      {
        label: translate('Update call'),
        value: 'CALL.UPDATE',
      },
      {
        label: translate('Update permission call'),
        value: 'CALL.UPDATE_PERMISSION',
      },
      {
        label: translate('Update permission proposal'),
        value: 'PROPOSAL.UPDATE_PERMISSION',
      },
      {
        label: translate('Update proposal'),
        value: 'PROPOSAL.UPDATE',
      },
      {
        label: translate('View people'),
        value: 'CALL.VIEW_PEOPLE',
      },
      {
        label: translate('View results'),
        value: 'CALL.VIEW_RESULTS',
      },
    ],
  },
  {
    label: translate('Customer'),
    options: [
      {
        label: translate('Contact update'),
        value: 'CUSTOMER.CONTACT_UPDATE',
      },
      {
        label: translate('List users'),
        value: 'CUSTOMER.LIST_USERS',
      },
      {
        label: translate('Update customer'),
        value: 'CUSTOMER.UPDATE',
      },
      {
        label: translate('View accounting'),
        value: 'CUSTOMER.VIEW_ACCOUNTING',
      },
      {
        label: translate('View reporting'),
        value: 'CUSTOMER.VIEW_REPORTING',
      },
      {
        label: translate('View team'),
        value: 'CUSTOMER.VIEW_TEAM',
      },
    ],
  },
  {
    label: translate('Customer actions for resources'),
    options: [
      {
        label: translate('Accept booking request for resource'),
        value: 'RESOURCE.ACCEPT_BOOKING_REQUEST',
      },
      {
        label: translate('Consumption limitation'),
        value: 'RESOURCE.CONSUMPTION_LIMITATION',
      },
      {
        label: translate('List importable for resource'),
        value: 'RESOURCE.LIST_IMPORTABLE',
      },
      {
        label: translate('List resource'),
        value: 'RESOURCE.LIST',
      },
      {
        label: translate('Manage API keys of resources used by the project or organization'),
        value: 'RESOURCE.MANAGE_CONSUMER_API_KEY',
      },
      {
        label: translate('Manage api key for resource'),
        value: 'RESOURCE.MANAGE_API_KEY',
      },
      {
        label: translate('Pull resource'),
        value: 'RESOURCE.PULL',
      },
      {
        label: translate('Reject booking request for resource'),
        value: 'RESOURCE.REJECT_BOOKING_REQUEST',
      },
      {
        label: translate('Request end date change'),
        value: 'RESOURCE.REQUEST_END_DATE_CHANGE',
      },
      {
        label: translate('Request limits change'),
        value: 'RESOURCE.REQUEST_LIMITS_CHANGE',
      },
      {
        label: translate('Reveal the shared API keys of resources used by the project or organization'),
        value: 'RESOURCE.REVEAL_API_KEY',
      },
      {
        label: translate('Set limits for resource'),
        value: 'RESOURCE.SET_LIMITS',
      },
      {
        label: translate('Set plan for resource'),
        value: 'RESOURCE.SET_PLAN',
      },
      {
        label: translate('Terminate resource'),
        value: 'RESOURCE.TERMINATE',
      },
      {
        label: translate('Update options for resource'),
        value: 'RESOURCE.UPDATE_OPTIONS',
      },
      {
        label: translate('Update resource'),
        value: 'RESOURCE.UPDATE',
      },
    ],
  },
  {
    label: translate('Infosystem'),
    options: [
      {
        label: translate('Approve dr gate for infosystem'),
        value: 'INFOSYSTEM.APPROVE_DR_GATE',
      },
      {
        label: translate('Create infosystem'),
        value: 'INFOSYSTEM.CREATE',
      },
      {
        label: translate('Delete infosystem'),
        value: 'INFOSYSTEM.DELETE',
      },
      {
        label: translate('Execute dr operation'),
        value: 'INFOSYSTEM.EXECUTE_DR_OPERATION',
      },
      {
        label: translate('Request dr operation'),
        value: 'INFOSYSTEM.REQUEST_DR_OPERATION',
      },
      {
        label: translate('Update infosystem'),
        value: 'INFOSYSTEM.UPDATE',
      },
      {
        label: translate('View infosystem'),
        value: 'INFOSYSTEM.VIEW',
      },
    ],
  },
  {
    label: translate('Invoice'),
    options: [
      {
        label: translate('List invoice'),
        value: 'INVOICE.LIST',
      },
    ],
  },
  {
    label: translate('Matrix_room'),
    options: [
      {
        label: translate('Create matrix room'),
        value: 'MATRIX_ROOM.CREATE',
      },
    ],
  },
  {
    label: translate('Offering'),
    options: [
      {
        label: translate('Accept call request'),
        value: 'OFFERING.ACCEPT_CALL_REQUEST',
      },
      {
        label: translate('Add endpoint'),
        value: 'OFFERING.ADD_ENDPOINT',
      },
      {
        label: translate('Archive offering'),
        value: 'OFFERING.ARCHIVE',
      },
      {
        label: translate('Archive plan'),
        value: 'OFFERING.ARCHIVE_PLAN',
      },
      {
        label: translate('Change where a site agent connects, what it runs and what access it grants'),
        value: 'OFFERING.UPDATE_AGENT_CONFIGURATION',
      },
      {
        label: translate('Create offering'),
        value: 'OFFERING.CREATE',
      },
      {
        label: translate('Create offering access subnet'),
        value: 'OFFERING_ACCESS_SUBNET.CREATE',
      },
      {
        label: translate('Create permission'),
        value: 'OFFERING.CREATE_PERMISSION',
      },
      {
        label: translate('Create plan'),
        value: 'OFFERING.CREATE_PLAN',
      },
      {
        label: translate('Create screenshot'),
        value: 'OFFERING.CREATE_SCREENSHOT',
      },
      {
        label: translate('Create user'),
        value: 'OFFERING.CREATE_USER',
      },
      {
        label: translate('Delete endpoint'),
        value: 'OFFERING.DELETE_ENDPOINT',
      },
      {
        label: translate('Delete offering'),
        value: 'OFFERING.DELETE',
      },
      {
        label: translate('Delete offering access subnet'),
        value: 'OFFERING_ACCESS_SUBNET.DELETE',
      },
      {
        label: translate('Delete permission'),
        value: 'OFFERING.DELETE_PERMISSION',
      },
      {
        label: translate('Delete screenshot'),
        value: 'OFFERING.DELETE_SCREENSHOT',
      },
      {
        label: translate('Delete user'),
        value: 'OFFERING.DELETE_USER',
      },
      {
        label: translate('Dry run script'),
        value: 'OFFERING.DRY_RUN_SCRIPT',
      },
      {
        label: translate('List offering'),
        value: 'OFFERING.LIST',
      },
      {
        label: translate('Manage backend resources'),
        value: 'OFFERING.MANAGE_BACKEND_RESOURCES',
      },
      {
        label: translate('Manage campaign'),
        value: 'OFFERING.MANAGE_CAMPAIGN',
      },
      {
        label: translate('Manage user group'),
        value: 'OFFERING.MANAGE_USER_GROUP',
      },
      {
        label: translate('Manage user role'),
        value: 'OFFERING.MANAGE_USER_ROLE',
      },
      {
        label: translate('Pause offering'),
        value: 'OFFERING.PAUSE',
      },
      {
        label: translate('Run the offering\'s site agent: register it, read its configuration and report what it ran'),
        value: 'OFFERING.MANAGE_AGENT',
      },
      {
        label: translate('Unpause offering'),
        value: 'OFFERING.UNPAUSE',
      },
      {
        label: translate('Update attributes'),
        value: 'OFFERING.UPDATE_ATTRIBUTES',
      },
      {
        label: translate('Update components'),
        value: 'OFFERING.UPDATE_COMPONENTS',
      },
      {
        label: translate('Update description'),
        value: 'OFFERING.UPDATE_DESCRIPTION',
      },
      {
        label: translate('Update endpoint'),
        value: 'OFFERING.UPDATE_ENDPOINT',
      },
      {
        label: translate('Update integration'),
        value: 'OFFERING.UPDATE_INTEGRATION',
      },
      {
        label: translate('Update location'),
        value: 'OFFERING.UPDATE_LOCATION',
      },
      {
        label: translate('Update offering'),
        value: 'OFFERING.UPDATE',
      },
      {
        label: translate('Update offering access subnet'),
        value: 'OFFERING_ACCESS_SUBNET.UPDATE',
      },
      {
        label: translate('Update options'),
        value: 'OFFERING.UPDATE_OPTIONS',
      },
      {
        label: translate('Update permission'),
        value: 'OFFERING.UPDATE_PERMISSION',
      },
      {
        label: translate('Update plan'),
        value: 'OFFERING.UPDATE_PLAN',
      },
      {
        label: translate('Update restriction for offeringuser'),
        value: 'OFFERINGUSER.UPDATE_RESTRICTION',
      },
      {
        label: translate('Update screenshot'),
        value: 'OFFERING.UPDATE_SCREENSHOT',
      },
      {
        label: translate('Update thumbnail'),
        value: 'OFFERING.UPDATE_THUMBNAIL',
      },
      {
        label: translate('Update user'),
        value: 'OFFERING.UPDATE_USER',
      },
    ],
  },
  {
    label: translate('Openstack'),
    options: [
      {
        label: translate('Console access'),
        value: 'OPENSTACK_INSTANCE.CONSOLE_ACCESS',
      },
      {
        label: translate('Manage gateway for openstack router'),
        value: 'OPENSTACK_ROUTER.MANAGE_GATEWAY',
      },
      {
        label: translate('Manage openstack instance'),
        value: 'OPENSTACK_INSTANCE.MANAGE',
      },
      {
        label: translate('Manage power for openstack instance'),
        value: 'OPENSTACK_INSTANCE.MANAGE_POWER',
      },
    ],
  },
  {
    label: translate('Order'),
    options: [
      {
        label: translate('Approve order'),
        value: 'ORDER.APPROVE',
      },
      {
        label: translate('Approve private for order'),
        value: 'ORDER.APPROVE_PRIVATE',
      },
      {
        label: translate('Cancel order'),
        value: 'ORDER.CANCEL',
      },
      {
        label: translate('Create order'),
        value: 'ORDER.CREATE',
      },
      {
        label: translate('Destroy order'),
        value: 'ORDER.DESTROY',
      },
      {
        label: translate('List order'),
        value: 'ORDER.LIST',
      },
      {
        label: translate('Reject order'),
        value: 'ORDER.REJECT',
      },
      {
        label: translate('Set consumer info for order'),
        value: 'ORDER.SET_CONSUMER_INFO',
      },
    ],
  },
  {
    label: translate('Other'),
    options: [
      {
        label: translate('Create access subnet'),
        value: 'ACCESS_SUBNET.CREATE',
      },
      {
        label: translate('Create lexis link'),
        value: 'LEXIS_LINK.CREATE',
      },
      {
        label: translate('Delete access subnet'),
        value: 'ACCESS_SUBNET.DELETE',
      },
      {
        label: translate('Delete lexis link'),
        value: 'LEXIS_LINK.DELETE',
      },
      {
        label: translate('Update access subnet'),
        value: 'ACCESS_SUBNET.UPDATE',
      },
    ],
  },
  {
    label: translate('Posix_id_pool'),
    options: [
      {
        label: translate('Manage posix id pool'),
        value: 'POSIX_ID_POOL.MANAGE',
      },
    ],
  },
  {
    label: translate('Project'),
    options: [
      {
        label: translate('Course account manage'),
        value: 'PROJECT.COURSE_ACCOUNT_MANAGE',
      },
      {
        label: translate('Create project'),
        value: 'PROJECT.CREATE',
      },
      {
        label: translate('Delete project'),
        value: 'PROJECT.DELETE',
      },
      {
        label: translate('List project'),
        value: 'PROJECT.LIST',
      },
      {
        label: translate('Request end date change'),
        value: 'PROJECT.REQUEST_END_DATE_CHANGE',
      },
      {
        label: translate('Review membership'),
        value: 'PROJECT.REVIEW_MEMBERSHIP',
      },
      {
        label: translate('Set end date'),
        value: 'PROJECT.SET_END_DATE',
      },
      {
        label: translate('Set slug'),
        value: 'PROJECT.SET_SLUG',
      },
      {
        label: translate('Update metadata'),
        value: 'PROJECT.UPDATE_METADATA',
      },
      {
        label: translate('Update project'),
        value: 'PROJECT.UPDATE',
      },
      {
        label: translate('View team'),
        value: 'PROJECT.VIEW_TEAM',
      },
    ],
  },
  {
    label: translate('Provider actions'),
    options: [
      {
        label: translate('Create robot account'),
        value: 'RESOURCE.CREATE_ROBOT_ACCOUNT',
      },
      {
        label: translate('Delete robot account'),
        value: 'RESOURCE.DELETE_ROBOT_ACCOUNT',
      },
      {
        label: translate('Generate api secret code'),
        value: 'SERVICE_PROVIDER.GENERATE_API_SECRET_CODE',
      },
      {
        label: translate('List course accounts'),
        value: 'SERVICE_PROVIDER.LIST_COURSE_ACCOUNTS',
      },
      {
        label: translate('List customer projects'),
        value: 'SERVICE_PROVIDER.LIST_CUSTOMER_PROJECTS',
      },
      {
        label: translate('List customers'),
        value: 'SERVICE_PROVIDER.LIST_CUSTOMERS',
      },
      {
        label: translate('List keys'),
        value: 'SERVICE_PROVIDER.LIST_KEYS',
      },
      {
        label: translate('List project permissions'),
        value: 'SERVICE_PROVIDER.LIST_PROJECT_PERMISSIONS',
      },
      {
        label: translate('List projects'),
        value: 'SERVICE_PROVIDER.LIST_PROJECTS',
      },
      {
        label: translate('List service accounts'),
        value: 'SERVICE_PROVIDER.LIST_SERVICE_ACCOUNTS',
      },
      {
        label: translate('List user customers'),
        value: 'SERVICE_PROVIDER.LIST_USER_CUSTOMERS',
      },
      {
        label: translate('List users'),
        value: 'SERVICE_PROVIDER.LIST_USERS',
      },
      {
        label: translate('Manage maintenance announcement for service provider'),
        value: 'SERVICE_PROVIDER.MANAGE_MAINTENANCE_ANNOUNCEMENT',
      },
      {
        label: translate('Manage offerings username'),
        value: 'SERVICE_PROVIDER.SET_OFFERINGS_USERNAME',
      },
      {
        label: translate('Manage service account'),
        value: 'SERVICE_ACCOUNT.MANAGE',
      },
      {
        label: translate('Manage users for resource'),
        value: 'RESOURCE.MANAGE_USERS',
      },
      {
        label: translate('Openstack image management for service provider'),
        value: 'SERVICE_PROVIDER.OPENSTACK_IMAGE_MANAGEMENT',
      },
      {
        label: translate('Register service provider'),
        value: 'SERVICE_PROVIDER.REGISTER',
      },
      {
        label: translate('Set backend id for resource'),
        value: 'RESOURCE.SET_BACKEND_ID',
      },
      {
        label: translate('Set backend metadata for resource'),
        value: 'RESOURCE.SET_BACKEND_METADATA',
      },
      {
        label: translate('Set end date for resource'),
        value: 'RESOURCE.SET_END_DATE',
      },
      {
        label: translate('Set slug for resource'),
        value: 'RESOURCE.SET_SLUG',
      },
      {
        label: translate('Set state for resource'),
        value: 'RESOURCE.SET_STATE',
      },
      {
        label: translate('Set usage for resource'),
        value: 'RESOURCE.SET_USAGE',
      },
      {
        label: translate('Submit report'),
        value: 'RESOURCE.SUBMIT_REPORT',
      },
      {
        label: translate('Update robot account'),
        value: 'RESOURCE.UPDATE_ROBOT_ACCOUNT',
      },
      {
        label: translate('View api secret code'),
        value: 'SERVICE_PROVIDER.GET_API_SECRET_CODE',
      },
      {
        label: translate('View revenue'),
        value: 'SERVICE_PROVIDER.GET_REVENUE',
      },
      {
        label: translate('View robot account customers'),
        value: 'SERVICE_PROVIDER.GET_ROBOT_ACCOUNT_CUSTOMERS',
      },
      {
        label: translate('View robot account projects'),
        value: 'SERVICE_PROVIDER.GET_ROBOT_ACCOUNT_PROJECTS',
      },
      {
        label: translate('View statistics'),
        value: 'SERVICE_PROVIDER.GET_STATISTICS',
      },
    ],
  },
  {
    label: translate('Software catalog'),
    options: [
      {
        label: translate('Push software catalog'),
        value: 'SOFTWARE_CATALOG.PUSH',
      },
    ],
  },
  {
    label: translate('Staff'),
    options: [
      {
        label: translate('Access staff'),
        value: 'STAFF.ACCESS',
      },
    ],
  },
  {
    label: translate('Support'),
    options: [
      {
        label: translate('Access support'),
        value: 'SUPPORT.ACCESS',
      },
    ],
  },
  {
    label: translate('Team members'),
    options: [
      {
        label: translate('Create permission customer'),
        value: 'CUSTOMER.CREATE_PERMISSION',
      },
      {
        label: translate('Create permission for infosystem'),
        value: 'INFOSYSTEM.CREATE_PERMISSION',
      },
      {
        label: translate('Create permission for resource'),
        value: 'RESOURCE.CREATE_PERMISSION',
      },
      {
        label: translate('Create permission for resource project'),
        value: 'RESOURCE_PROJECT.CREATE_PERMISSION',
      },
      {
        label: translate('Create permission project'),
        value: 'PROJECT.CREATE_PERMISSION',
      },
      {
        label: translate('Delete permission customer'),
        value: 'CUSTOMER.DELETE_PERMISSION',
      },
      {
        label: translate('Delete permission for infosystem'),
        value: 'INFOSYSTEM.DELETE_PERMISSION',
      },
      {
        label: translate('Delete permission for resource'),
        value: 'RESOURCE.DELETE_PERMISSION',
      },
      {
        label: translate('Delete permission for resource project'),
        value: 'RESOURCE_PROJECT.DELETE_PERMISSION',
      },
      {
        label: translate('Delete permission project'),
        value: 'PROJECT.DELETE_PERMISSION',
      },
      {
        label: translate('List invitation'),
        value: 'INVITATION.LIST',
      },
      {
        label: translate('List permission reviews'),
        value: 'CUSTOMER.LIST_PERMISSION_REVIEWS',
      },
      {
        label: translate('Update permission customer'),
        value: 'CUSTOMER.UPDATE_PERMISSION',
      },
      {
        label: translate('Update permission for infosystem'),
        value: 'INFOSYSTEM.UPDATE_PERMISSION',
      },
      {
        label: translate('Update permission for resource'),
        value: 'RESOURCE.UPDATE_PERMISSION',
      },
      {
        label: translate('Update permission for resource project'),
        value: 'RESOURCE_PROJECT.UPDATE_PERMISSION',
      },
      {
        label: translate('Update permission project'),
        value: 'PROJECT.UPDATE_PERMISSION',
      },
    ],
  },
];
