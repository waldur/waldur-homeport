import { detectOS, formatFilesize } from '@/core/utils';
import { translate } from '@/i18n';

export const getResourceAccessEndpoints = (resource, offering) => {
  const os = detectOS();
  let endpoints = [
    ...(resource.endpoints || []),
    ...(offering.endpoints || []),
  ];
  if (os === 'Windows') {
    endpoints = endpoints.filter((endpoint) => !isSshFormat(endpoint.url));
  }
  return endpoints;
};

// The schemes the backend accepts for an endpoint URL.
const ENDPOINT_PROTOCOLS = [
  'http:',
  'https:',
  'ssh:',
  'rdp:',
  'ldap:',
  'ldaps:',
];

/** The endpoint URL to link to, or undefined for one that could run script
 * (`javascript:`, `data:`) or that browsers would open on another host than
 * it shows (a `\` in it, or a scheme-relative `//host`): only absolute URLs
 * are linked. Endpoints stored before the backend refused such URLs can
 * still hold them. */
export const endpointHref = (url?: string): string | undefined => {
  if (!url || url.includes('\\')) {
    return undefined;
  }
  try {
    return ENDPOINT_PROTOCOLS.includes(new URL(url).protocol) ? url : undefined;
  } catch {
    return undefined;
  }
};

/** Why an endpoint is shown without a link. */
export const getUnlinkedEndpointReason = () =>
  translate(
    'This address is not opened from here: it could run a script or lead to another site than it shows.',
  );

export const isSshFormat = (url) => {
  try {
    const parsedUrl = new URL(url);
    return parsedUrl.protocol === 'ssh:';
  } catch {
    return false;
  }
};

const RESOURCE_TYPE_LABELS = {
  'VMware.VirtualMachine': translate('vSphere virtual machine'),
  'VMware.Disk': translate('VM disk'),
  'VMware.Port': translate('VM network adapter'),
  'OpenStack.DnsZone': translate('DNS zone'),
  'OpenStack.DnsRecordSet': translate('DNS record'),
};

export const formatResourceType = (resource) => {
  if (!resource.resource_type) return '';
  if (RESOURCE_TYPE_LABELS[resource.resource_type]) {
    return RESOURCE_TYPE_LABELS[resource.resource_type];
  }
  const parts = resource.resource_type.split('.');
  return parts[0] + ' ' + parts[1];
};

export const formatFlavor = (limits) => {
  const parts = [
    {
      label: translate('vCPU'),
      value: limits.cores,
    },
    {
      label: translate('RAM'),
      value: limits.ram && formatFilesize(limits.ram),
    },
  ];

  return parts
    .filter((part) => part.value)
    .map((part) => `${part.value} ${part.label}`)
    .join(', ');
};

export const formatSummary = (resource) => {
  const parts = [];
  if (resource.image_name) {
    parts.push(resource.image_name);
  }
  const flavor = formatFlavor(resource);
  if (flavor) {
    parts.push(flavor);
  }
  const summary = parts.join(', ');
  return summary;
};
