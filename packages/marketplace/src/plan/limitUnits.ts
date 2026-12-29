import { OfferingComponent, PublicOfferingDetails } from 'waldur-js-client';

import { LimitParser } from './types';

/**
 * Offerings whose limits the backend keeps in other units than people read:
 * memory and disk in MB, shown and typed in GB. Kept here rather than with
 * the portal's provider plugins, so that every app shows the same amounts.
 */
interface LimitUnits {
  /** From what is shown to what the backend stores. */
  serialize: LimitParser;
  /** From what the backend stores to what is shown. */
  parse: LimitParser;
}

const serializeVolumeTypeLimits = (limits) =>
  Object.keys(limits)
    .filter((key) => key.startsWith('gigabytes_') && limits[key])
    .reduce(
      (r, i) => ({
        ...r,
        [i]: limits[i],
      }),
      {},
    );

const serializeTenantLimits = (limits) => {
  if (!limits) return limits;
  const { cores, ram, storage, ...rest } = limits;
  return {
    ...rest,
    cores,
    ram: ram && ram * 1024,
    storage: storage && storage * 1024,
    ...serializeVolumeTypeLimits(limits),
  };
};

const parseTenantLimits = (limits) => {
  if (!limits) return limits;
  const { cores, ram, storage, ...rest } = limits;
  return {
    ...rest,
    cores,
    ram: ram && ram / 1024,
    storage: storage && storage / 1024,
    ...serializeVolumeTypeLimits(limits),
  };
};

const serializeVmwareLimits = (limits) =>
  limits && {
    cpu: limits.cpu,
    ram: limits.ram && limits.ram * 1024,
    disk: limits.disk && limits.disk * 1024,
  };

const parseVmwareLimits = (limits) =>
  limits && {
    cpu: limits.cpu,
    ram: limits.ram && limits.ram / 1024,
    disk: limits.disk && limits.disk / 1024,
  };

/** By offering type: OpenStack's TENANT_TYPE and VMware's VMWARE_VM. */
const LIMIT_UNITS: Record<string, LimitUnits> = {
  'OpenStack.Tenant': {
    serialize: serializeTenantLimits,
    parse: parseTenantLimits,
  },
  'VMware.VirtualMachine': {
    serialize: serializeVmwareLimits,
    parse: parseVmwareLimits,
  },
};

const getLimitUnits = (offeringType: string): LimitUnits | undefined =>
  Object.prototype.hasOwnProperty.call(LIMIT_UNITS, offeringType)
    ? LIMIT_UNITS[offeringType]
    : undefined;

const unchanged: LimitParser = (limits) => limits;

export const getFormLimitSerializer = (offeringType: string): LimitParser =>
  getLimitUnits(offeringType)?.serialize || unchanged;

export const getFormLimitParser = (offeringType: string): LimitParser =>
  getLimitUnits(offeringType)?.parse || unchanged;

const BUILTIN_TYPES = ['ram', 'cores', 'storage'];

const filterTenantComponents = (offering, components) => {
  const storageMode = (offering.plugin_options || {}).storage_mode || 'fixed';
  if (storageMode == 'fixed') {
    return components.filter(
      (c) => BUILTIN_TYPES.includes(c.type) || !c.is_builtin,
    );
  } else {
    return components.filter((c) => c.type !== 'storage');
  }
};

/** The components of an offering that its customers see. */
export const filterOfferingComponents = (
  offering: Pick<PublicOfferingDetails, 'type' | 'components'>,
): OfferingComponent[] =>
  offering.type === 'OpenStack.Tenant'
    ? filterTenantComponents(offering, offering.components)
    : offering.components;
