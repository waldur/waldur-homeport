/**
 * Limits as a resource form shows them and as the API takes them, for the
 * offering types whose units differ: an OpenStack tenant's and a VMware
 * VM's RAM and storage are GB on screen and MB in the API. The portal does
 * the same through waldur-marketplace (src/plan/limitUnits.ts); every other
 * type keeps its limits as they are.
 */
type Limits = Record<string, any> | undefined | null;

const OPENSTACK_TENANT = 'OpenStack.Tenant';
const VMWARE_VM = 'VMware.VirtualMachine';

const volumeTypeLimits = (limits: Record<string, any>) =>
  Object.fromEntries(
    Object.entries(limits).filter(
      ([key, value]) => key.startsWith('gigabytes_') && value,
    ),
  );

const scale = (value, factor: number) => value && value * factor;

const convert =
  (factor: number) =>
  (offeringType: string) =>
  (limits: Limits): Limits => {
    if (!limits) return limits;
    if (offeringType === OPENSTACK_TENANT) {
      const { cores, ram, storage, ...rest } = limits;
      return {
        ...rest,
        cores,
        ram: scale(ram, factor),
        storage: scale(storage, factor),
        ...volumeTypeLimits(limits),
      };
    }
    if (offeringType === VMWARE_VM) {
      return {
        cpu: limits.cpu,
        ram: scale(limits.ram, factor),
        disk: scale(limits.disk, factor),
      };
    }
    return limits;
  };

/** From the API's units to the form's. */
export const getFormLimitParser = convert(1 / 1024);

/** From the form's units to the API's. */
export const getFormLimitSerializer = convert(1024);
